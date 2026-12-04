#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""gaze.py — GAZE 故障排查路由（只做排查，不做修复）。

读三类机器证据：截图（看 / LOOK）、控制台日志（读 / LISTEN）、探针 JSON（测 / PROBE），
对 cards/index.json 里的症状卡做字典匹配，输出一张排查单到 out/triage.json。

- 0 token：不调用模型，纯本地查表。
- 缺哪个通道就跳过哪个，不许崩；没有 PIL、没有截图、没有日志、没有探针都能跑。
- 判定字段不写时间戳；同输入同输出，字段顺序固定。

用法：
    python gaze.py --shot shot.png --log console.txt --probe probe.json
    python gaze.py --selftest
"""

import argparse
import json
import re
import sys
from pathlib import Path

SCRIPT_DIR = Path(__file__).resolve().parent
CARDS_DIR = SCRIPT_DIR / "cards"
OUT_DIR = SCRIPT_DIR / "out"
INDEX_FILE = CARDS_DIR / "index.json"

# 页面写死的阈值口径，不另造：
#   帧率：掉到 30 fps 以下按性能问题处理；60 fps 为目标档。
#   GC：单次 GC > 16ms 记为抖动超阈值。
#   draw calls：性能卡对照线 200。
FPS_LOW = 30
GC_JITTER_MS = 16
DRAWCALL_BUDGET = 200

MATCH_THRESHOLD = 0.40

# --- 关键词匹配层（第三波新增；原有 listen / probe / look 打分逻辑一字未动）---
# 关键词分只做加法叠加：final = 原分数 + KW_WEIGHT × 关键词归一化分。
# 开关置 False 时整层不参与打分与排序，退回旧行为。
KW_ENABLED = True
KW_WEIGHT = 0.55          # 关键词分并入总分的加权系数
KW_MIN_KEYWORD_LEN = 2    # 参与匹配的关键词最小长度（过短词不参与，避免误命中）


# --------------------------------------------------------------------------- #
# 索引加载
# --------------------------------------------------------------------------- #

def load_cards():
    """读取 cards/index.json；索引缺失时直接报错，不内置第二份卡表。"""
    if not INDEX_FILE.exists():
        raise SystemExit(f"找不到卡索引：{INDEX_FILE}")
    cards = json.loads(INDEX_FILE.read_text(encoding="utf-8"))
    return {c["id"]: c for c in cards}


# --------------------------------------------------------------------------- #
# 关键词层 · 对卡片 keywords（中文口语 + 英文术语）做命中计分
# --------------------------------------------------------------------------- #

def _alnum_key(text):
    """英文/数字归一：去分隔符并小写，让 colorSpace / color space 能对上。"""
    return re.sub(r"[^a-z0-9]+", "", text.lower())


def _keyword_hit(keyword, text_raw, text_alnum):
    """单个关键词是否命中输入文本；中文走子串，英文走归一后子串。"""
    kw = keyword.strip()
    if not kw or len(kw) < KW_MIN_KEYWORD_LEN:
        return False
    if re.search(r"[A-Za-z]", kw):
        return _alnum_key(kw) in text_alnum
    return kw in text_raw


def keyword_score(card, text_raw, text_alnum):
    """返回 (归一化关键词分, 命中词列表)。

    长词优先：每个命中词按字符长度计权；命中数按卡片自身词表归一化，
    结果落在 [0, 1]，词表长短不同的卡之间可比。
    """
    kws = [k for k in card.get("keywords", []) if k and len(k) >= KW_MIN_KEYWORD_LEN]
    if not kws:
        return 0.0, []
    hits = [k for k in kws if _keyword_hit(k, text_raw, text_alnum)]
    if not hits:
        return 0.0, []
    raw = sum(len(k) for k in hits) / sum(len(k) for k in kws)
    return raw, hits


# --------------------------------------------------------------------------- #
# 通道一 · 看 / LOOK（截图像素统计，Pillow；缺依赖或缺图自动跳过）
# --------------------------------------------------------------------------- #

def read_shot(shot_path):
    if not shot_path:
        return {"status": "skipped", "reason": "未提供 --shot"}
    path = Path(shot_path)
    if not path.exists():
        return {"status": "skipped", "reason": f"截图不存在：{shot_path}"}
    try:
        from PIL import Image
    except ImportError:
        return {"status": "skipped", "reason": "Pillow 不可用，图像通道跳过"}

    try:
        img = Image.open(path).convert("RGB")
        img.thumbnail((256, 256))
        width, height = img.size
        pix = img.load()
        pixels = [pix[x, y] for y in range(height) for x in range(width)]
    except Exception as exc:  # 图片打不开不能拖垮整个排查
        return {"status": "skipped", "reason": f"截图读取失败：{exc}"}

    # 背景取量化后最常见的颜色桶
    bins = {}
    for r, g, b in pixels:
        key = (r // 16 * 16, g // 16 * 16, b // 16 * 16)
        bins[key] = bins.get(key, 0) + 1
    bg = max(bins, key=bins.get)

    def near_bg(px):
        return all(abs(px[i] - bg[i]) <= 24 for i in range(3))

    non_empty = sum(1 for px in pixels if not near_bg(px)) / len(pixels)
    black = sum(1 for r, g, b in pixels if r < 16 and g < 16 and b < 16) / len(pixels)

    # 边缘密度：相邻像素灰度差超过阈值的比例
    gray = [int(0.299 * r + 0.587 * g + 0.114 * b) for r, g, b in pixels]
    edges = 0
    checked = 0
    for y in range(height):
        for x in range(width):
            i = y * width + x
            if x + 1 < width:
                checked += 1
                if abs(gray[i] - gray[i + 1]) > 28:
                    edges += 1
            if y + 1 < height:
                checked += 1
                if abs(gray[i] - gray[i + width]) > 28:
                    edges += 1
    edge_density = edges / checked if checked else 0.0

    main_color = "#{:02X}{:02X}{:02X}".format(bg[0], bg[1], bg[2])
    return {
        "status": "ok",
        "non_empty": round(non_empty, 4),
        "main_color": main_color,
        "black_ratio": round(black, 4),
        "edge_density": round(edge_density, 4),
        "size": [width, height],
    }


# --------------------------------------------------------------------------- #
# 通道二 · 读 / LISTEN（日志错误码匹配，只用索引里登记的报错串）
# --------------------------------------------------------------------------- #

def match_log_text(text, cards):
    """在日志文本里找登记过的报错串，返回 [(card_id, error, line_no)]。"""
    hits = []
    if not text:
        return hits
    lines = text.splitlines()
    for card in cards.values():
        for error in card.get("errors", []):
            if not error:
                continue
            for idx, line in enumerate(lines, start=1):
                if error in line:
                    hits.append({"card": card["id"], "error": error, "line": idx})
                    break
    return hits


def read_log(log_path, cards):
    if not log_path:
        return {"status": "skipped", "reason": "未提供 --log"}
    path = Path(log_path)
    if not path.exists():
        return {"status": "skipped", "reason": f"日志不存在：{log_path}"}
    text = path.read_text(encoding="utf-8", errors="replace")
    hits = match_log_text(text, cards)
    return {"status": "ok", "lines": len(lines) if (lines := text.splitlines()) else 0,
            "matches": hits, "text": text}


# --------------------------------------------------------------------------- #
# 通道四 · 测 / PROBE（帧率 / 实体 / 显存 / GC / draw calls，阈值触发）
# --------------------------------------------------------------------------- #

def read_probe(probe_path):
    if not probe_path:
        return {"status": "skipped", "reason": "未提供 --probe"}
    path = Path(probe_path)
    if not path.exists():
        return {"status": "skipped", "reason": f"探针文件不存在：{probe_path}"}
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except Exception as exc:
        return {"status": "skipped", "reason": f"探针 JSON 解析失败：{exc}"}

    reading = {
        "fps": raw.get("fps"),
        "entities": raw.get("entities"),
        "vram": raw.get("vram"),
        "gc": raw.get("gc"),
        "drawCalls": raw.get("drawCalls", raw.get("draw_calls")),
    }
    flags = {
        "low_fps": reading["fps"] is not None and reading["fps"] < FPS_LOW,
        "gc_jitter": reading["gc"] is not None and reading["gc"] > GC_JITTER_MS,
        "high_drawcalls": reading["drawCalls"] is not None
        and reading["drawCalls"] > DRAWCALL_BUDGET,
        "no_entities": reading["entities"] == 0,
    }
    return {"status": "ok", "reading": reading, "flags": flags}


# --------------------------------------------------------------------------- #
# 打分与裁决
# --------------------------------------------------------------------------- #

def build_kw_map(cards, listen):
    """预计算每张卡的关键词分；层开关关闭或无文本时全部记 0。"""
    if not KW_ENABLED:
        return {cid: (0.0, []) for cid in cards}
    text_raw = listen.get("text") or ""
    text_alnum = _alnum_key(text_raw)
    return {cid: keyword_score(card, text_raw, text_alnum)
            for cid, card in cards.items()}


def score_cards(cards, look, listen, probe, kw_map=None):
    """按证据给每张卡打分；冲突时不看分数高，看 verify 能否更快证伪（见 verdict-table）。"""
    results = []
    listen_by_card = {m["card"]: m for m in listen.get("matches", [])}
    flags = probe.get("flags", {})
    look_ok = look.get("status") == "ok"
    probe_ok = probe.get("status") == "ok"
    kw_map = kw_map or {}

    for cid, card in cards.items():
        score = 0.0
        evidence = []
        evidence_line = ""

        # 读通道：登记报错串命中，最强信号
        if cid in listen_by_card:
            hit = listen_by_card[cid]
            score += 0.50
            evidence.append("listen")
            evidence_line = f"line {hit['line']} · {hit['error']}"

        # 测通道：只判性能与空场景
        if probe_ok:
            if cid == "G-01" and flags.get("no_entities"):
                score += 0.30
                evidence.append("probe")
                evidence_line = evidence_line or "probe: entities 0"
            if cid == "G-02" and flags.get("low_fps"):
                score += 0.15
                evidence.append("probe")
                evidence_line = evidence_line or "probe: fps 低于 30"
            if cid == "G-10":
                if flags.get("low_fps"):
                    score += 0.20
                if flags.get("gc_jitter"):
                    score += 0.30
                if flags.get("high_drawcalls"):
                    score += 0.30
                if flags.get("low_fps") or flags.get("gc_jitter") or flags.get("high_drawcalls"):
                    evidence.append("probe")
                    evidence_line = evidence_line or "probe: 帧率 / GC / draw calls 超阈值"
            if cid == "G-12" and flags.get("high_drawcalls"):
                score += 0.05
                evidence.append("probe")

        # 看通道：像素统计旁证，不单独定卡
        if look_ok:
            if cid == "G-01" and look["non_empty"] < 0.05 and look["edge_density"] < 0.02:
                score += 0.20
                evidence.append("look")
                evidence_line = evidence_line or "look: 近乎全黑、边缘密度 0"
            if cid == "G-04" and look["black_ratio"] > 0.5 \
                    and 0.1 <= look["non_empty"] <= 0.7:
                score += 0.20
                evidence.append("look")
                evidence_line = evidence_line or "look: 大面积纯黑、高光缺失"

        # 关键词层：口语 / 术语命中，加法叠加，不改动上面任何原有加分
        kw, kw_hits = kw_map.get(cid, (0.0, []))
        if kw > 0:
            score += KW_WEIGHT * kw
            evidence.append("keyword")
            if not evidence_line:
                evidence_line = "关键词命中：" + ", ".join(kw_hits[:3])

        if score <= 0:
            continue

        results.append({
            "card": cid,
            "name": card["name"],
            "confidence": round(min(score, 0.99), 2),
            "evidence_line": evidence_line,
            "verify": card["verify"],
            "channels": evidence,
            "criterion": card["criterion"],
        })

    results.sort(key=lambda r: (-r["confidence"], r["card"]))
    return results


def route(look, listen, probe, cards):
    kw_map = build_kw_map(cards, listen)
    matches = [r for r in score_cards(cards, look, listen, probe, kw_map)
               if r["confidence"] >= MATCH_THRESHOLD]
    # 人工核对表：非自动化卡不进自动命中；按关键词相关性降序，无命中时保持索引顺序
    manual_scored = [
        (cid, c, kw_map.get(cid, (0.0, []))[0])
        for cid, c in cards.items() if not c["automated"]
    ]
    manual_scored.sort(key=lambda t: (-t[2], t[0]))
    manual = [
        {"id": cid, "name": c["name"], "file": c["file"], "criterion": c["criterion"]}
        for cid, c, _ in manual_scored
    ]

    any_evidence = any(ch.get("status") == "ok" for ch in (look, listen, probe))
    if matches:
        status = "matched"
        note = "命中可自动路由的症状卡；模型拿排查单执行，跑完再跑 verify。"
        manual_out = []
    elif any_evidence:
        status = "manual"
        note = "证据不足以自动路由到卡；下列卡需人工或交互核对，不硬凑。"
        manual_out = manual
    else:
        status = "no-evidence"
        note = "三件套都没取到；先按 references/evidence-channels.md 收截图、日志、探针。"
        manual_out = manual

    return {
        "status": status,
        "evidence": {"look": look, "listen": listen, "probe": probe},
        "matches": matches,
        "manual_cards": manual_out,
        "note": note,
    }


# --------------------------------------------------------------------------- #
# 输出与控制台
# --------------------------------------------------------------------------- #

def write_triage(result, out_path):
    out_path = Path(out_path)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(
        json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def print_report(result):
    if result["matches"]:
        top = result["matches"][0]
        print(f"→ {top['name']} ({top['confidence']})")
        print(f"  {top['evidence_line']}")
        print(f"  verify: {top['verify']}")
        if len(result["matches"]) > 1:
            print("  其他沾边卡：" + ", ".join(
                f"{m['name']} ({m['confidence']})" for m in result["matches"][1:]))
    else:
        print(f"状态：{result['status']} — {result['note']}")
        if result["manual_cards"]:
            names = ", ".join(c["name"] for c in result["manual_cards"][:8])
            print(f"  待人工 / 交互核对的卡：{names} 等 {len(result['manual_cards'])} 张")


# --------------------------------------------------------------------------- #
# 内置自测
# --------------------------------------------------------------------------- #

SELFTEST_CASES = [
    {
        "label": "F-01 白屏 / 初始化顺序",
        "expected": "G-01",
        "look": {"status": "skipped", "reason": "selftest 无截图"},
        "listen": {"status": "ok", "lines": 3, "matches": [
            {"card": "G-01", "error": "Cannot read properties of undefined (reading 'add')",
             "line": 2}]},
        "probe": {"status": "ok", "reading": {"fps": 60, "entities": 0, "vram": 0,
                  "gc": 0, "drawCalls": 0},
                  "flags": {"low_fps": False, "gc_jitter": False,
                            "high_drawcalls": False, "no_entities": True}},
    },
    {
        "label": "F-19 物理插件未挂载",
        "expected": "G-02",
        "look": {"status": "skipped", "reason": "selftest 无截图"},
        "listen": {"status": "ok", "lines": 2, "matches": [
            {"card": "G-02", "error": "collider is not a function", "line": 2}]},
        "probe": {"status": "ok", "reading": {"fps": 12, "entities": 1, "vram": 0,
                  "gc": 18, "drawCalls": 0},
                  "flags": {"low_fps": True, "gc_jitter": True,
                            "high_drawcalls": False, "no_entities": False}},
    },
    {
        "label": "F-26 掉帧 / draw 偏高 / GC 抖",
        "expected": "G-10",
        "look": {"status": "skipped", "reason": "selftest 无截图"},
        "listen": {"status": "ok", "lines": 1, "matches": [
            {"card": "G-12", "error": "WARN texture atlas 4096×4096", "line": 1}]},
        "probe": {"status": "ok", "reading": {"fps": 38, "entities": 12, "vram": 180,
                  "gc": 22, "drawCalls": 412},
                  "flags": {"low_fps": True, "gc_jitter": True,
                            "high_drawcalls": True, "no_entities": False}},
    },
    {
        "label": "Godot 类型 / 信号调用缺失",
        "expected": "G-03",
        "look": {"status": "skipped", "reason": "selftest 无截图"},
        "listen": {"status": "ok", "lines": 1, "matches": [
            {"card": "G-03", "error": "Invalid call. Nonexistent function", "line": 1}]},
        "probe": {"status": "skipped", "reason": "selftest 无探针"},
    },
    {
        "label": "贴图未解码 / 路径写错",
        "expected": "G-04",
        "look": {"status": "skipped", "reason": "selftest 无截图"},
        "listen": {"status": "ok", "lines": 1, "matches": [
            {"card": "G-04", "error": "Texture marked for update but no image data",
             "line": 1}]},
        "probe": {"status": "skipped", "reason": "selftest 无探针"},
    },
]


def run_selftest(cards):
    passed = 0
    for case in SELFTEST_CASES:
        result = route(case["look"], case["listen"], case["probe"], cards)
        top = result["matches"][0]["card"] if result["matches"] else None
        ok = top == case["expected"]
        passed += int(ok)
        mark = "PASS" if ok else "FAIL"
        top_conf = result["matches"][0]["confidence"] if result["matches"] else "-"
        print(f"[{mark}] {case['label']}")
        print(f"      期望 {case['expected']}，命中 {top}（置信度 {top_conf}）")
        if not ok:
            print(f"      其他候选：{[m['card'] for m in result['matches']]}")
    print(f"\n自测结果：{passed}/{len(SELFTEST_CASES)} 通过")
    return passed == len(SELFTEST_CASES)


# --------------------------------------------------------------------------- #
# 入口
# --------------------------------------------------------------------------- #

def main():
    parser = argparse.ArgumentParser(description="GAZE 故障排查路由：读证据，出排查单，不做修复。")
    parser.add_argument("--shot", help="跑起来的截图路径（PNG/JPG）")
    parser.add_argument("--log", help="控制台 / 引擎日志文本路径")
    parser.add_argument("--probe", help="探针读数 JSON 路径")
    parser.add_argument("--out", default=str(OUT_DIR / "triage.json"),
                        help="排查单输出路径（默认 out/triage.json）")
    parser.add_argument("--selftest", action="store_true", help="跑内置用例，不读外部文件")
    args = parser.parse_args()

    cards = load_cards()

    if args.selftest:
        ok = run_selftest(cards)
        sys.exit(0 if ok else 1)

    look = read_shot(args.shot)
    listen = read_log(args.log, cards)
    probe = read_probe(args.probe)
    result = route(look, listen, probe, cards)

    write_triage(result, args.out)
    print_report(result)
    print(f"\n排查单已写入：{Path(args.out).resolve()}")


if __name__ == "__main__":
    main()

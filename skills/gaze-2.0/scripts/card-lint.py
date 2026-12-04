#!/usr/bin/env python3
"""card-lint.py — 症状卡格式校验

用法：
    python card-lint.py cards/G-01-scene-boot-order.md
    python card-lint.py cards/            # 校验整个目录

支持两类卡：
    运行时卡：有 **验证命令**，症状需带数值
    人工卡：有 **检查项**，症状可为描述

退出码：0 全部通过；1 有卡片不合格。
"""
import sys
import re
from pathlib import Path

REQUIRED = ["症状", "证据", "判据", "来源"]
VERIFY_KEYS = ["验证命令", "检查项"]
RUNTIME_KW = ("fps", "像素", "draw call", "entities", "实体数", "毫秒", "ms")


def read_text(path: Path) -> str:
    """按 utf-8-sig → utf-8 → gbk 回退读取，避免中文乱码导致误判。"""
    for enc in ("utf-8-sig", "utf-8", "gbk"):
        try:
            return path.read_text(encoding=enc)
        except UnicodeDecodeError:
            continue
    return path.read_text(encoding="utf-8", errors="ignore")


def lint_one(path: Path) -> list[str]:
    text = read_text(path)
    problems = []

    for field in REQUIRED:
        if f"**{field}**" not in text:
            problems.append(f"缺字段：{field}")

    if not any(f"**{k}**" in text for k in VERIFY_KEYS):
        problems.append("缺验证入口：验证命令或检查项")

    m = re.search(r"\*\*症状\*\*：(.+)", text)
    if m:
        symptom = m.group(1)
        if any(k.lower() in symptom.lower() for k in RUNTIME_KW) and not re.search(r"\d", symptom):
            problems.append("运行时卡的症状没有数值，无法量化")

    if "**验证命令**" in text:
        m = re.search(r"\*\*验证命令\*\*：\s*```(?:bash|sh)?\s*\n(.+?)```", text, re.S)
        if not m:
            problems.append("验证命令块格式不对（应为 ```bash ... ```）")
        else:
            cmd = m.group(1).strip()
            if "--expect" not in cmd and "exit" not in cmd.lower() and "grep" not in cmd:
                problems.append("验证命令可能缺少判据（建议 --expect 或退出码）")

    m = re.search(r"\*\*判据\*\*：(.+)", text)
    if m and not any(k in m.group(1) for k in ("不", "否则", "才", "仍", "重")):
        problems.append("判据没写不通过怎么办")

    return problems


def main() -> int:
    if len(sys.argv) < 2:
        print(__doc__)
        return 1

    target = Path(sys.argv[1])
    if target.is_dir():
        files = sorted(target.glob("*.md"))
    elif target.is_file():
        files = [target]
    else:
        print(f"路径不存在：{target}")
        return 1

    total_bad = 0
    for f in files:
        problems = lint_one(f)
        if problems:
            total_bad += 1
            print(f"[FAIL] {f.name}")
            for p in problems:
                print(f"       - {p}")
        else:
            print(f"[ OK ] {f.name}")

    print(f"\n共 {len(files)} 张，{total_bad} 张不合格。")
    return 0 if total_bad == 0 else 1


if __name__ == "__main__":
    sys.exit(main())

"""Reads or sets one value in a .env file. The value comes through the environment, so that it never shows in `ps`."""
import os
import re
import sys

path, action, name = sys.argv[1:]
lines = open(path, encoding="utf-8").read().splitlines()
at = next((i for i, line in enumerate(lines) if re.match(rf"\s*(export\s+)?{re.escape(name)}\s*=", line)), None)

if action == "get":
    raw = lines[at].split("=", 1)[1].strip() if at is not None else ""
    quoted = re.match(r"""(['"])(.*)\1\s*(#.*)?$""", raw)
    print(quoted[2] if quoted else re.sub(r"(^|\s+)#.*", "", raw))
else:
    value = os.environ["VALUE"]
    if "\n" in value or "'" in value:
        sys.exit("A value can't contain a single quote or a line break.")
    line = f"{name}={value}" if re.fullmatch(r"[\w@:/.,+-]*", value) else f"{name}='{value}'"
    lines[len(lines) if at is None else at:len(lines) if at is None else at + 1] = [line]
    # Written beside it and swapped in, so an interruption can't leave half a file.
    fd = os.open(path + ".new", os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")
    os.replace(path + ".new", path)

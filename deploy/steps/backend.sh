# Python packages, in the project's own environment.
cd "$BACKEND"
[ -x "$PYTHON" ] || uv venv -q --python "$PYTHON_VERSION" .venv
export VIRTUAL_ENV=$BACKEND/.venv
# The CPU build of PyTorch is several gigabytes smaller, and there is no graphics card to use the other.
"$PYTHON" -c 'import importlib.util as u, sys; sys.exit(not u.find_spec("torch"))' ||
  uv pip install -q torch --index-url https://download.pytorch.org/whl/cpu
uv pip install -q -r requirements.txt
"$PYTHON" --version

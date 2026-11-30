#!/bin/sh
# Installs scripts/check.sh as this repo's git pre-commit hook.
# Run once after the local repo is created:  sh scripts/install-hook.sh
cd "$(git rev-parse --show-toplevel)" || exit 1
mkdir -p .git/hooks
cat > .git/hooks/pre-commit <<'HOOK'
#!/bin/sh
exec sh "$(git rev-parse --show-toplevel)/scripts/check.sh"
HOOK
chmod +x .git/hooks/pre-commit
echo "Pre-commit check installed."

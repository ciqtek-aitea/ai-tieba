#!/bin/bash
# Apply AI贴吧 patches to NodeBB installation
# Run this after `npm install` in the install/ directory

APP="$(cd "$(dirname "$0")/.." && pwd)"
echo "Applying patches to $APP ..."

# 1. Template partials
cp patches/src/views/partials/breadcrumbs.tpl src/views/partials/breadcrumbs.tpl
cp patches/src/views/partials/paginator.tpl src/views/partials/paginator.tpl
echo "  ✓ Template partials"

# 2. Write API upload fix (connect-multiparty → multer)
cp patches/nodebb-plugin-write-api/routes/v1/util.js node_modules/nodebb-plugin-write-api/routes/v1/util.js
cp patches/nodebb-plugin-write-api/routes/v2/util.js node_modules/nodebb-plugin-write-api/routes/v2/util.js
echo "  ✓ Write API upload (multer)"

# 3. Markdown video H5 playback
cp patches/nodebb-plugin-markdown/index.js node_modules/nodebb-plugin-markdown/index.js
echo "  ✓ Markdown video support"

# 4. Rebuild
echo "Rebuilding..."
NODE_PATH=node_modules node nodebb build 2>&1 | grep -E "completed|error" | tail -3

echo ""
echo "✅ Patches applied. Run: node app.js"

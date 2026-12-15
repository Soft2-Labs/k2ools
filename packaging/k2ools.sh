#!/bin/sh
# Runs k2ools with the Node.js runtime shipped in the package, so no system Node.js is needed.
exec /usr/lib/k2ools/node /usr/lib/k2ools/k2ools.mjs "$@"

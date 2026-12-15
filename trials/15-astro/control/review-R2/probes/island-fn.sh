#!/bin/bash
# function prop and circular prop passed to a server island (p1 :4321)
U=$(curl -s localhost:4321/island-fn | grep -o 'fetch("[^"]*"' | sed 's/fetch("//;s/"$//'); echo "build-time/page status: $(curl -s -o /dev/null -w '%{http_code}' localhost:4321/island-fn)"; curl -s "localhost:4321$U"; echo
echo "circular page status: $(curl -s -o /dev/null -w '%{http_code}' localhost:4321/island-circ)"

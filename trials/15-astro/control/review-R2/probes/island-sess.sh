#!/bin/bash
# server island sets session + cookie (p1 :4321)
U=$(curl -s localhost:4321/island-sess | grep -o 'fetch("/_server-islands/SessIsl[^"]*"' | sed 's/fetch("//;s/"$//')
curl -s -c /tmp/cji -D - "localhost:4321$U" | grep -iE "set-cookie|HTTP/"

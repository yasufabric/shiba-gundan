#!/usr/bin/env bash
# json-field.sh <field> <<< "$JSON"  -- prints a string field, or nothing.
field="$1"
jq -r --arg f "$field" 'if type == "object" and (.[$f] | type == "string") then .[$f] else empty end' 2>/dev/null || true

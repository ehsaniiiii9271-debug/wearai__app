#!/bin/bash
curl -s -D - -X POST -H "Content-Type: application/json" -d '{"prompt": "a cute cat"}' "https://text.pollinations.ai/" -o /dev/null

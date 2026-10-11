#!/bin/bash
curl -s -D - -X POST -H "Content-Type: application/json" -d '{"prompt": "a cute cat", "width": 512, "height": 512, "nologo": true}' "https://image.pollinations.ai/" -o cat.jpg

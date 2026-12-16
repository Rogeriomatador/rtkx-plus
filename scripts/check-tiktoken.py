"""Optional offline cross-check once the Python o200k_base vocabulary is cached."""
import json
import subprocess
from pathlib import Path

import tiktoken

ROOT = Path(__file__).resolve().parents[1]
# Only synthetic inputs from the checked-in generator. No project files or MCP sessions.
CASES = r"""
const {fixtures}=require('./scripts/counter-bench.cjs')
const {tokenCount}=require('./token-counter.cjs')
let state=719
const random=n=>(state=Math.imul(state,1664525)+1013904223>>>0)%n
const alphabet=['ç','A','b','☕','你','🏆','が','\t','\n','\r\n',' ','_','e\u0301','42','{x}','/','<|endoftext|>']
const examples=Object.values(fixtures())
for(let i=0;i<2000;i++)examples.push(Array.from({length:random(100)+1},()=>alphabet[random(alphabet.length)]).join(''))
console.log(JSON.stringify(examples.map(text=>[text,tokenCount(text)])))
"""


def main():
    entries = json.loads(subprocess.check_output(["node", "-e", CASES], cwd=ROOT))
    ref = tiktoken.get_encoding("o200k_base")
    total = 0
    for i, (text, count) in enumerate(entries):
        expected = len(ref.encode_ordinary(text))
        if count != expected:
            raise ValueError(f"sample {i}, expected {expected}, got {count}")
        total += count
    print(json.dumps({"tiktoken": tiktoken.__version__, "encoding": "o200k_base",
                      "samples": len(entries), "tokens": total, "mismatches": 0}))


if __name__ == "__main__":
    main()

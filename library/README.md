# The library

One short playbook per topic, merged from the best of two much larger collections, [ECC](https://github.com/affaan-m/ECC) and the previous Agent Studio, which hold about 670 skills and 184,000 lines between them. What NVIDIA learned about agents that use a computer comes from [NOCA](https://github.com/NVIDIA/NOCA).

Claude Code never lists these, so they take up no room in a session. `/agent-studio:pick` and `/agent-studio:build` find the few that fit a job and open them then.

A playbook says only what a strong model would otherwise get wrong, forget or choose differently: traps, numbers, the order of things, and how to prove the result. `from` in each file names what it was made from. `test/library.test.js` keeps them short, findable and free of loose ends.

## Credit

Where `from` says `noca/`, the ideas come from NVIDIA-Labs Open Computer Agent (NOCA), Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES, Apache License 2.0. They are in our own words, and none of its code or text is copied here. The same holds for the gates `resend` and `unproven` and for the handoff after a compaction.

Everything else is new text too, and the knowledge is in good part ECC's, used under its licence:

> MIT License
>
> Copyright (c) 2026 Affaan Mustafa
>
> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

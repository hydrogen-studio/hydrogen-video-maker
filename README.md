# Hydrogen Video Maker

Type one prompt and get a narrated animated video. For Windows 10/11. In development, not released yet.

## Run it

1. Install Node.js 22 or newer.
2. For AI writing, install [Ollama](https://ollama.com) and run `ollama pull llama3.2`. You can also paste a script.
3. In this folder, run `npm install`, then `npm start`.

Script format:

```json
{"scenes":[{"layout":"title","heading":"Rainbows","narration":"Here is how a rainbow forms."}]}
```

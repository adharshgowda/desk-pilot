const { spawn } = require("node:child_process");
const { createInterface } = require("node:readline");
const { Speech } = require("./speech");
const { validate, LocalCommands } = require("./commands");

const psScript = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$list = [System.Speech.Recognition.SpeechRecognitionEngine]::InstalledRecognizers()
if (-not $list -or $list.Count -eq 0) {
  [Console]::Out.WriteLine('{"ready":false,"error":"No Windows speech recognizer installed."}')
  exit 0
}
$rec = New-Object System.Speech.Recognition.SpeechRecognitionEngine($list[0].Culture)
$rec.LoadGrammar((New-Object System.Speech.Recognition.DictationGrammar))
$apps = @("whatsapp","email","mail","gmail","outlook","chrome","edge","browser","youtube","downloads","desktop","documents","pictures","videos","calculator","notepad","settings","terminal","vscode","discord","telegram","spotify","teams","zoom","word","excel","files")
$openChoices = New-Object System.Speech.Recognition.Choices($apps)
$openPrefix = New-Object System.Speech.Recognition.Choices(@("open","launch","start"))
$openGb = New-Object System.Speech.Recognition.GrammarBuilder
$openGb.Append($openPrefix)
$openGb.Append($openChoices)
$rec.LoadGrammar((New-Object System.Speech.Recognition.Grammar($openGb)))
$cmdChoices = New-Object System.Speech.Recognition.Choices(@(
  "scroll down","scroll up","scroll left","scroll right",
  "click","double click","right click",
  "screenshot","take a screenshot","show numbers","hide numbers",
  "next tab","previous tab","close tab","new tab","zoom in","zoom out",
  "move pointer left","move pointer right","move pointer up","move pointer down","move pointer to center",
  "move mouse left","move mouse right","move mouse up","move mouse down","move mouse to center",
  "record 3","record 5","a little more"
))
$rec.LoadGrammar((New-Object System.Speech.Recognition.Grammar(New-Object System.Speech.Recognition.GrammarBuilder($cmdChoices))))
[Console]::Out.WriteLine('{"ready":true}')
[Console]::Out.Flush()
while ($true) {
  $line = [Console]::In.ReadLine()
  if ($null -eq $line) { break }
  $sep = $line.IndexOf(' ')
  if ($sep -le 0) { continue }
  $id = $line.Substring(0, $sep)
  $b64 = $line.Substring($sep + 1)
  $text = ""
  $err = $null
  try {
    $bytes = [Convert]::FromBase64String($b64)
    $ms = New-Object System.IO.MemoryStream(, $bytes)
    $rec.SetInputToWaveStream($ms)
    $res = $rec.Recognize()
    if ($res -and $res.Text) { $text = $res.Text }
    $ms.Dispose()
  } catch {
    $err = $_.Exception.Message
  }
  $out = @{ id = $id; text = $text; error = $err } | ConvertTo-Json -Compress
  [Console]::Out.WriteLine($out)
  [Console]::Out.Flush()
}
$rec.Dispose()
`.trim();

class WindowsSpeech {
  constructor(spawnProc = spawn) {
    this.spawnProc = spawnProc;
    this.nextId = 1;
    this.pending = new Map();
    this.child = null;
    this.starting = null;
  }

  ensure() {
    if (process.platform !== "win32")
      return Promise.reject(
        Error("Windows speech is only available on Windows."),
      );
    if (this.starting) return this.starting;
    this.starting = new Promise((resolve, reject) => {
      const encoded = Buffer.from(psScript, "utf16le").toString("base64");
      const child = (this.child = this.spawnProc(
        "powershell.exe",
        ["-NoProfile", "-NonInteractive", "-EncodedCommand", encoded],
        { stdio: ["pipe", "pipe", "pipe"], windowsHide: true },
      ));
      const rl = createInterface({ input: child.stdout });
      let ready = false;
      const fail = (err) => {
        if (this.child === child) {
          this.child = null;
          this.starting = null;
        }
        for (const item of this.pending.values()) item.reject(err);
        this.pending.clear();
        if (!ready) reject(err);
      };
      rl.on("line", (line) => {
        let msg;
        try {
          msg = JSON.parse(line);
        } catch {
          return;
        }
        if (!ready && typeof msg.ready === "boolean") {
          ready = true;
          if (msg.ready) resolve();
          else fail(Error(msg.error || "Windows speech unavailable."));
          return;
        }
        const entry = this.pending.get(String(msg.id));
        if (!entry) return;
        this.pending.delete(String(msg.id));
        if (msg.error) entry.reject(Error(msg.error));
        else entry.resolve(String(msg.text || "").trim());
      });
      child.once("error", fail);
      child.once("exit", () =>
        fail(Error("Windows speech recognizer stopped.")),
      );
    });
    return this.starting;
  }

  async voiceReady() {
    await this.ensure();
  }

  async recognize(wavDataUrl, signal) {
    signal?.throwIfAborted?.();
    await this.ensure();
    signal?.throwIfAborted?.();
    const b64 = String(wavDataUrl || "").split(",")[1] || "";
    if (!b64) return "";
    const id = String(this.nextId++);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(Error("Speech recognition timed out."));
      }, 15000);
      const onAbort = () => {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(signal.reason || Error("Aborted"));
      };
      signal?.addEventListener?.("abort", onAbort, { once: true });
      this.pending.set(id, {
        resolve: (text) => {
          clearTimeout(timer);
          signal?.removeEventListener?.("abort", onAbort);
          resolve(text);
        },
        reject: (err) => {
          clearTimeout(timer);
          signal?.removeEventListener?.("abort", onAbort);
          reject(err);
        },
      });
      this.child.stdin.write(id + " " + b64 + "\n");
    });
  }

  close() {
    if (this.child) {
      this.child.kill();
      this.child = null;
      this.starting = null;
    }
  }
}

class LocalVoiceClient {
  constructor(callbacks, recognizer) {
    Object.assign(this, callbacks);
    this.shortcuts ??= new LocalCommands();
    this.recognizer = recognizer;
    this.rate = 16000;
    this.closed = false;
    this.speech = new Speech(
      () => {
        this.interrupt?.();
        this.status("Listening…");
      },
      (audio, pending) => this.ask(null, audio, pending),
      this.prepare,
      this.rate,
    );
    this.speech.useLocalTranscription((audio, signal) =>
      this.recognizer.recognize(audio, signal),
    );
  }
  async voiceReady() {
    await this.recognizer.voiceReady();
  }
  audio(bytes) {
    if (!this.closed) this.speech.push(bytes);
  }
  interrupt() {
    this.turn?.abort();
    this.forwarded?.interrupt?.();
  }
  async ask(text, audio, pending) {
    if (this.closed) return;
    this.turn?.abort();
    const turn = (this.turn = pending?.controller ?? new AbortController());
    try {
      if (audio) {
        this.arm?.();
        this.status("Transcribing…");
        text = await this.speech.transcript(audio, turn.signal, pending);
        if (turn.signal.aborted) return;
        if (!text) return this.done("Listening…");
      }
      if (this.onTranscript) {
        await this.onTranscript(text, this);
        return;
      }
      const numbered = this.numbers?.(text);
      if (numbered) {
        const result = await numbered;
        if (!turn.signal.aborted) this.done(result);
        return;
      }
      const step = this.shortcuts.match(text, this.language, {
        fullAccess: this.fullAccess,
      });
      if (step) {
        const result = await this.act(
          validate([step], { fullAccess: this.fullAccess }),
          true,
        );
        if (turn.signal.aborted) return;
        this.shortcuts.completed(step);
        this.done(result || "Done · " + text);
        return;
      }
      if (this.point && (await this.point(text))) {
        if (!turn.signal.aborted) this.done("Marked · " + text);
        return;
      }
      if (this.forward) {
        await this.forward(text, this);
        return;
      }
      this.done(
        `Heard “${text}”. Connect an AI provider in Settings for general questions.`,
      );
    } catch (e) {
      if (!turn.signal.aborted) this.error(e.message);
    }
  }
  close() {
    this.closed = true;
    this.turn?.abort();
    this.speech.reset();
  }
}

module.exports = { WindowsSpeech, LocalVoiceClient };

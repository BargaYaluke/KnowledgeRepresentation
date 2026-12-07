# Abyss Archive

A Chinese-language, turn-based stealth game built with SWI-Prolog. You guide two divers through a flooded research station while security robots plan their moves with Pyperplan.

## Install from source

Open a Conda-enabled PowerShell terminal on 64-bit Windows. For a first install, run the following commands. If you already have the `abyss-archive` environment, skip the creation step and activate it.

```powershell
git clone https://github.com/BargaYaluke/KnowledgeRepresentation.git
cd KnowledgeRepresentation
conda env create --file environment.yml
conda activate abyss-archive
.\scripts\setup.ps1
```

The environment file installs Python and Pyperplan. The setup script installs SWI-Prolog into the same environment.

## Run

With the environment active, start the local server from the project directory.

```powershell
swipl -q -s src/web_server.pl -g web_server:serve -t halt
```

Open [the game](http://127.0.0.1:8042/) in your browser. Keep the terminal open while playing. Press **Ctrl+C** to stop the server. For the text adventure, run `swipl -q -s src/play_zh.pl -g play_zh:play -t halt` instead.

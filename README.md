# Abyss Archive

A Chinese-language, turn-based stealth game built with SWI-Prolog. You guide two divers through a flooded station while security robots plan their moves with Pyperplan.

## Install and run

Clone the repository or extract the project ZIP. On 64-bit Windows, open PowerShell with Conda available. From the project directory, run the setup script once, then start the game.

```powershell
.\scripts\setup.ps1
.\start.ps1
```

Open [http://127.0.0.1:8042/](http://127.0.0.1:8042/) in your browser. Select the large button on the Chinese title screen to start or continue. Progress saves automatically after each action. Use the same browser to continue.

Press **Ctrl+C** in the server terminal to stop the game. To play the text version, run `.\start.ps1 -Mode text`.

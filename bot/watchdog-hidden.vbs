' Lanza el vigilante de marea_bot sin mostrar ninguna ventana.
' Lo usa la tarea programada "MareaBot" del Programador de tareas.
Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")
folder = fso.GetParentFolderName(WScript.ScriptFullName)
shell.CurrentDirectory = folder
shell.Run "node.exe """ & fso.BuildPath(folder, "watchdog.js") & """", 0, False

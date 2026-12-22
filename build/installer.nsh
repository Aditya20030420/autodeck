; Extra steps for the Windows installer (electron-builder picks this file up by name).

; Runs first, before the old version is removed. Two things used to make the old uninstaller give up with
; "Failed to uninstall old application files ...: 2", so both are dealt with up front:
;  1. a running AutoDeck (window, tray icon, helper processes) holds files in the old folder, so close it;
;  2. versions up to 1.0.85 carried about 2,350 unused Android build files under resources\app.asar.unpacked. Some of their paths are so long
;     that, once the old uninstaller moves them to the temp folder, they pass Windows' 260-character limit and the move fails (worse with a
;     longer user name). Nothing in the app uses them, so remove them here (\\?\ lifts the length limit); the uninstaller then has little left to do.
; The installer is named AutoDeck-Setup-*.exe, so this cannot close itself. Saved tasks live outside the program folder and are never touched.
!macro customInit
  nsExec::Exec `"$SYSDIR\taskkill.exe" /F /T /IM "AutoDeck.exe"`
  Pop $0
  Sleep 1500
  ; where the old version lives (the install folder is not known yet this early, so ask the registry; the default is where it installs itself)
  ReadRegStr $R6 HKCU "${INSTALL_REGISTRY_KEY}" InstallLocation
  ${if} $R6 == ""
    StrCpy $R6 "$LOCALAPPDATA\Programs\AutoDeck"
  ${endIf}
  ${if} ${FileExists} "$R6\resources\app.asar.unpacked\*.*"
    nsExec::Exec `"$SYSDIR\cmd.exe" /C rd /S /Q "\\?\$R6\resources\app.asar.unpacked"`
    Pop $0
  ${endIf}
!macroend

; If the old version still cannot be removed, say what to do instead of "...: 2".
!macro customUnInstallCheck
  ${if} $R0 != 0
    MessageBox MB_OK|MB_ICONEXCLAMATION "The old version of AutoDeck could not be removed (code $R0).$\r$\n$\r$\nClose AutoDeck completely (also from the icon next to the clock, or in Task Manager), then run this installer again. Your tasks are kept." /SD IDOK
    DetailPrint `Uninstall was not successful. Uninstaller error code: $R0.`
    SetErrorLevel 2
    Quit
  ${endif}
!macroend

!macro customUnInstallCheckCurrentUser
  !insertmacro customUnInstallCheck
!macroend

; Extra steps for the Windows installer (electron-builder picks this file up by name).

; Runs first, before the old version is removed: close AutoDeck if it is still running (the window, the tray icon and its helper
; processes). A running app keeps its files locked, which made the update fail with "Failed to uninstall old application files".
; The installer is named AutoDeck-Setup-*.exe, so this cannot close itself. Saved tasks live outside the program folder and are not touched.
!macro customInit
  nsExec::Exec `"$SYSDIR\taskkill.exe" /F /T /IM "AutoDeck.exe"`
  Pop $0
  Sleep 1500
!macroend

; If the old version still cannot be removed, say what to do instead of "...: 2".
!macro customUnInstallCheck
  ${if} $R0 != 0
    MessageBox MB_OK|MB_ICONEXCLAMATION "The old version of AutoDeck could not be removed (code $R0).$\r$\n$\r$\nClose AutoDeck completely (also from the icon next to the clock, or in Task Manager), then run this installer again. Your tasks are kept."
    DetailPrint `Uninstall was not successful. Uninstaller error code: $R0.`
    SetErrorLevel 2
    Quit
  ${endif}
!macroend

!macro customUnInstallCheckCurrentUser
  !insertmacro customUnInstallCheck
!macroend

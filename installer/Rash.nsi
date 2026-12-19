Unicode true
!include "MUI2.nsh"
!include "x64.nsh"
!include "FileFunc.nsh"
!define ARP "Software\Microsoft\Windows\CurrentVersion\Uninstall\Rash"
!define ICON "..\src-tauri\icons\icon.ico"
Name "Rash V2"
OutFile "Rash-Setup.exe"
InstallDir "$LOCALAPPDATA\Programs\Rash"
RequestExecutionLevel user
SetCompressor /SOLID lzma
SetCompressorDictSize 16
ManifestDPIAware true
BrandingText "Rash   /   V2"
VIProductVersion "2.0.0.0"
VIAddVersionKey "ProductName" "Rash"
VIAddVersionKey "CompanyName" "monsteri24"
VIAddVersionKey "FileDescription" "Rash V2 Setup"
VIAddVersionKey "FileVersion" "2.0.0"
VIAddVersionKey "ProductVersion" "2.0.0"
VIAddVersionKey "LegalCopyright" "Rash contributors"
!define MUI_ICON "${ICON}"
!define MUI_UNICON "${ICON}"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "$(Welcome)"
!define MUI_WELCOMEPAGE_TEXT "$(Intro)"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\Rash.exe"
!define MUI_FINISHPAGE_SHOWREADME
!define MUI_FINISHPAGE_SHOWREADME_TEXT "$(Desktop)"
!define MUI_FINISHPAGE_SHOWREADME_FUNCTION MakeDesktop
!define MUI_FINISHPAGE_SHOWREADME_NOTCHECKED
!define MUI_FINISHPAGE_NOREBOOTSUPPORT
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_UNPAGE_FINISH
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "Finnish"
LangString Welcome ${LANG_FINNISH} "Asenna Rash V2"
LangString Welcome ${LANG_ENGLISH} "Install Rash V2"
LangString Intro ${LANG_FINNISH} "Asennus lisää Rash-editorin ja Companion-palvelun käynnistimen Käynnistä-valikkoon. Companion käynnistyy vain pyynnöstä.$\r$\n$\r$\nSulje Rash ja Companion ennen asennusta. Editorin käyttö vaatii WebView2 Runtimen.$\r$\n$\r$\nAsennuskansio$\r$\n$INSTDIR"
LangString Intro ${LANG_ENGLISH} "Setup adds Rash and a separate Companion launcher to your Start menu. Companion only runs when you start it.$\r$\n$\r$\nClose Rash and Companion before installing. The editor requires WebView2 Runtime.$\r$\n$\r$\nInstall location$\r$\n$INSTDIR"
LangString Desktop ${LANG_FINNISH} "Luo työpöydälle pikakuvake"
LangString Desktop ${LANG_ENGLISH} "Create a desktop shortcut"
LangString Busy ${LANG_FINNISH} "Sulje Rash ja Companion ja yritä uudelleen."
LangString Busy ${LANG_ENGLISH} "Close Rash and Companion, then retry."
Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "Rash requires 64-bit Windows."
    Abort
  ${EndIf}
  SetShellVarContext current
  SetRegView 64
  StrCpy $INSTDIR "$LOCALAPPDATA\Programs\Rash"
FunctionEnd
Function un.onInit
  SetShellVarContext current
  SetRegView 64
  StrCmp $INSTDIR "$LOCALAPPDATA\Programs\Rash" +2
  Abort
FunctionEnd
Function MakeDesktop
  CreateShortcut "$DESKTOP\Rash.lnk" "$INSTDIR\Rash.exe"
  WriteRegDWORD HKCU "${ARP}" "RashDesktop" 1
FunctionEnd
!macro CheckLock item
  ${If} ${FileExists} "$INSTDIR\${item}"
    ${Do}
      System::Call 'kernel32::CreateFileW(w "$INSTDIR\${item}", i 0x40000000, i 0, p 0, i 3, i 128, p 0) p.r0'
      ${If} $0 != -1
        System::Call 'kernel32::CloseHandle(p r0)'
        ${ExitDo}
      ${EndIf}
      MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "$(Busy)" IDRETRY +2
      Abort
    ${Loop}
  ${EndIf}
!macroend
Section "Rash"
  !insertmacro CheckLock "Rash.exe"
  !insertmacro CheckLock "Companion\node.exe"
  SetOutPath "$INSTDIR"
  SetOverwrite on
  File /r "${STAGE}\*.*"
  SetOutPath "$INSTDIR"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateDirectory "$SMPROGRAMS\Rash"
  CreateShortcut "$SMPROGRAMS\Rash\Rash.lnk" "$INSTDIR\Rash.exe"
  CreateShortcut "$SMPROGRAMS\Rash\Rash Companion.lnk" "$INSTDIR\Start-Companion.cmd" "" "$INSTDIR\Rash.exe"
  CreateShortcut "$SMPROGRAMS\Rash\Rash - Ohje.lnk" "$INSTDIR\LUE-MINUT.txt"
  WriteRegStr HKCU "${ARP}" "DisplayName" "Rash"
  WriteRegStr HKCU "${ARP}" "Publisher" "monsteri24"
  WriteRegStr HKCU "${ARP}" "DisplayVersion" "2.0.0"
  WriteRegStr HKCU "${ARP}" "DisplayIcon" "$INSTDIR\Rash.exe,0"
  WriteRegStr HKCU "${ARP}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${ARP}" "UninstallString" '$\"$INSTDIR\Uninstall.exe$\"'
  WriteRegStr HKCU "${ARP}" "QuietUninstallString" '$\"$INSTDIR\Uninstall.exe$\" /S'
  WriteRegDWORD HKCU "${ARP}" "NoModify" 1
  WriteRegDWORD HKCU "${ARP}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  WriteRegDWORD HKCU "${ARP}" "EstimatedSize" $0
SectionEnd
Section "Uninstall"
  !insertmacro CheckLock "Rash.exe"
  !insertmacro CheckLock "Companion\node.exe"
  ReadRegDWORD $0 HKCU "${ARP}" "RashDesktop"
  ${If} $0 == 1
    Delete "$DESKTOP\Rash.lnk"
  ${EndIf}
  Delete "$SMPROGRAMS\Rash\Rash.lnk"
  Delete "$SMPROGRAMS\Rash\Rash Companion.lnk"
  Delete "$SMPROGRAMS\Rash\Rash - Ohje.lnk"
  RMDir "$SMPROGRAMS\Rash"
  !include "remove.nsh"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "${ARP}"
SectionEnd

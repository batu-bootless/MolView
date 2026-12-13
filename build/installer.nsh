; MolView kurulum programı eklentisi (electron-builder NSIS).
;
; 1) Geçici dosyalar kurulum sürücüsünde: kurulum programı uygulama paketini önce Windows'un geçici
;    klasörüne (C:) yazıp orada açar, sonra kurulum klasörüne kopyalar. D:'ye kurulumda bu, C:'de
;    birkaç GB boş alan isterdi. Paket açılmadan hemen önce geçici klasör kurulum sürücüsüne
;    (<kurulum klasörünün üstü>\MolView-kurulum-gecici, olmazsa <sürücü>\MolView-kurulum-gecici)
;    taşınır; dosyalar yerleşince eski yerine döner ve bu klasör silinir.
; 2) Yeni kurulumda (güncelleme değil, sessiz kurulum değil) eksik Mol yapay zekâ modellerini indirmeyi
;    önerir (MolView.exe --mol-denetle sorar; modeller zaten varsa hiçbir şey sorulmaz). İndirmeyi uygulamanın kendisi yapar: MolView.exe --mol-kurulum küçük bir ilerleme
;    penceresi açar (çok bağlantılı, kaldığı yerden sürer); modeller kurulum sürücüsüne iner.
; 3) "Çalışan uygulama" denetimi yalnızca kurulum klasörünün İÇİNDEKİ işlemlere bakar ve kendi işlemini
;    hariç tutar. electron-builder'ın denetimi yolu kurulum klasörünün adıyla BAŞLAYAN her işlemi kapatıyordu:
;    D:\MolView kurulumunda D:\MolView-guncelleme\… içinden çalışan kurulum programı kendini kapatıyor,
;    eski sürümün kaldırıcısı da kurulum programını kapatıp yarım kurulum bırakıyordu.
; 4) Eski sürümün kaldırıcısı, kurulum başka sürücüdeyse dosyaları C:'deki geçici klasöre taşımak yerine
;    kurulum sürücüsündeki bir geçici klasör kullanır (C: doluyken kaldırma yarıda kalmasın).
; 5) Uygulama içinden güncellemede kurulum bitince "Son" sayfası beklenmez: MolView kendiliğinden açılır.
; 6) Kullanıcının kurulum klasörüne koyduğu klasör ve dosyalar (ör. çalışma alanı) güncellemede silinmez:
;    eski sürüm kaldırılmadan önce kurulum klasörünün yanındaki bir klasöre taşınır, yeni sürüm yerleşince
;    geri konur. Kaldırmada <üst klasör>\MolView-kullanici-verileri'nde bırakılır. Uygulamanın kendi
;    dosyalarına dokunulmaz. Güncellemede uygulamanın kendiliğinden kapanması (verilerini diske yazması)
;    zorla kapatmadan önce birkaç saniye beklenir.

Var molKeepDir ; kurulum klasöründen geçici olarak taşınan kullanıcı dosyalarının yeri ("" taşınan yok)
!ifndef BUILD_UNINSTALLER
  Var molOrigPluginsDir
  Var molTempDir
  Var molUninstTemp
  Var molOldTemp
  Var molOldTmp
!endif

; --- Kurulum klasöründeki kullanıcı dosyaları ---
; $R9 = kurulum klasöründeki girdinin adı → $R8 = "1" kullanıcıya ait, "0" uygulamanın kendi dosyası
!macro molIsUserEntry
  StrCpy $R8 "1"
  ${if} $R9 == "."
  ${orIf} $R9 == ".."
    StrCpy $R8 "0"
  ${elseIf} ${FileExists} "$INSTDIR\$R9\*.*"
    ${if} $R9 == "resources"
    ${orIf} $R9 == "locales"
    ${orIf} $R9 == "swiftshader"
      StrCpy $R8 "0"
    ${endIf}
  ${else}
    StrCpy $R7 $R9 4 -4
    ${if} $R7 == ".exe"
    ${orIf} $R7 == ".dll"
    ${orIf} $R7 == ".pak"
    ${orIf} $R9 == "icudtl.dat"
    ${orIf} $R9 == "snapshot_blob.bin"
    ${orIf} $R9 == "v8_context_snapshot.bin"
    ${orIf} $R9 == "vk_swiftshader_icd.json"
    ${orIf} $R9 == "LICENSE"
    ${orIf} $R9 == "LICENSE.electron.txt"
    ${orIf} $R9 == "LICENSES.chromium.html"
    ${orIf} $R9 == "version"
    ${orIf} $R9 == "uninstallerIcon.ico"
      StrCpy $R8 "0"
    ${endIf}
  ${endIf}
!macroend

; Kullanıcı girdilerini <kurulum klasörünün üstü>\<_NAME> klasörüne taşır (aynı sürücü: anlık). $molKeepDir'e yazar.
!macro molKeepUserFiles _NAME
  Push $R6
  Push $R7
  Push $R8
  Push $R9
  Push $0
  StrCpy $molKeepDir ""
  GetFullPathName $R6 "$INSTDIR\.."
  StrCpy $R7 $R6 1 -1
  ${if} $R7 == "\"
    StrCpy $R6 $R6 -1
  ${endIf}
  StrCpy $R6 "$R6\${_NAME}"
  ${if} ${FileExists} "$R6\*.*"
    System::Call 'kernel32::GetTickCount() i .R7'
    StrCpy $R6 "$R6-$R7"
  ${endIf}
  ClearErrors
  FindFirst $0 $R9 "$INSTDIR\*.*"
  ${DoUntil} ${Errors}
    !insertmacro molIsUserEntry
    ${if} $R8 == "1"
      ${if} $molKeepDir == ""
        ClearErrors
        CreateDirectory $R6
        ${if} ${FileExists} "$R6\*.*"
          StrCpy $molKeepDir $R6
        ${endIf}
      ${endIf}
      ${if} $molKeepDir != ""
        ClearErrors
        Rename "$INSTDIR\$R9" "$molKeepDir\$R9"
        ${if} ${Errors}
          DetailPrint "Taşınamadı (kurulum klasöründe kaldı): $INSTDIR\$R9"
        ${else}
          DetailPrint "Kullanıcı dosyası korunuyor: $R9 → $molKeepDir"
        ${endIf}
      ${endIf}
    ${endIf}
    ClearErrors
    FindNext $0 $R9
  ${loop}
  FindClose $0
  ClearErrors
  Pop $0
  Pop $R9
  Pop $R8
  Pop $R7
  Pop $R6
!macroend

; Taşınanları kurulum klasörüne geri koyar; boşalan geçici klasör silinir (boş değilse silinmez, veri kaybolmaz).
!macro molRestoreUserFiles
  ${if} $molKeepDir != ""
    Push $R9
    Push $0
    ClearErrors
    FindFirst $0 $R9 "$molKeepDir\*.*"
    ${DoUntil} ${Errors}
      ${if} $R9 != "."
      ${andIf} $R9 != ".."
        ${if} ${FileExists} "$INSTDIR\$R9"
          ; aynı adla yeni sürümün dosyası geldi (eski sürümde bilinmeyen bir uygulama dosyası): eski kopya
          ; dosyaysa silinir; klasörse yerinde bırakılır
          ${ifNot} ${FileExists} "$molKeepDir\$R9\*.*"
            Delete "$molKeepDir\$R9"
          ${endIf}
        ${else}
          ClearErrors
          Rename "$molKeepDir\$R9" "$INSTDIR\$R9"
          ${if} ${Errors}
            DetailPrint "Geri konamadı, şurada duruyor: $molKeepDir\$R9"
          ${endIf}
        ${endIf}
      ${endIf}
      ClearErrors
      FindNext $0 $R9
    ${loop}
    FindClose $0
    ClearErrors
    RMDir $molKeepDir
    ClearErrors
    StrCpy $molKeepDir ""
    Pop $0
    Pop $R9
  ${endIf}
!macroend

; --- Çalışan uygulama denetimi (kurulum ve kaldırma) ---
; $2 = kendi işlem kimliğimiz. Dönüş: 0 → kurulum klasöründe çalışan işlem var.
!macro molFindApp _RET
  ${if} $IsPowerShellAvailable == 0
    nsExec::Exec `"$PowerShellPath" -NoProfile -NonInteractive -C "if (@(Get-CimInstance -ClassName Win32_Process | ? {$$_.ProcessId -ne $2 -and $$_.Path -and $$_.Path.StartsWith('$INSTDIR\', 'OrdinalIgnoreCase')}).Count -gt 0) { exit 0 } else { exit 1 }"`
    Pop ${_RET}
  ${else}
    nsExec::Exec `"$CmdPath" /C tasklist /FI "USERNAME eq %USERNAME%" /FI "IMAGENAME eq ${APP_EXECUTABLE_FILENAME}" /FO CSV /NH | "$SYSDIR\findstr.exe" /B /I /C:"\"${APP_EXECUTABLE_FILENAME}\""`
    Pop ${_RET}
  ${endIf}
!macroend

!macro molKillApp
  ${if} $IsPowerShellAvailable == 0
    nsExec::Exec `"$PowerShellPath" -NoProfile -NonInteractive -C "Get-CimInstance -ClassName Win32_Process | ? {$$_.ProcessId -ne $2 -and $$_.Path -and $$_.Path.StartsWith('$INSTDIR\', 'OrdinalIgnoreCase')} | % { Stop-Process -Id $$_.ProcessId -Force -ErrorAction SilentlyContinue }"`
  ${else}
    nsExec::Exec `"$CmdPath" /C taskkill /F /IM "${APP_EXECUTABLE_FILENAME}" /FI "PID ne $2" /FI "USERNAME eq %USERNAME%"`
  ${endIf}
  Pop $0
!macroend

!macro customCheckAppRunning
  !insertmacro IS_POWERSHELL_AVAILABLE
  Push $0
  Push $1
  Push $2
  System::Call 'kernel32::GetCurrentProcessId() i .r2'
  ${if} ${isUpdated}
    Sleep 300
  ${endIf}
  !insertmacro molFindApp $0
  ${if} $0 == 0
    ${ifNot} ${isUpdated}
      MessageBox MB_OKCANCEL|MB_ICONEXCLAMATION "$(appRunning)" /SD IDOK IDOK mol_app_stop
      Quit
    ${endIf}
    ; güncellemede uygulamaya kendiliğinden kapanması (verilerini diske yazması) için en çok ~15 sn
    StrCpy $1 0
    mol_app_wait:
      Sleep 1000
      IntOp $1 $1 + 1
      !insertmacro molFindApp $0
      StrCmp $0 0 0 mol_app_gone
      IntCmp $1 15 mol_app_stop mol_app_wait mol_app_stop
    mol_app_stop:
    DetailPrint "$(appClosing)"
    !insertmacro molKillApp
    Sleep 300
    StrCpy $1 0
    mol_app_loop:
      IntOp $1 $1 + 1
      !insertmacro molFindApp $0
      ${if} $0 == 0
        Sleep 1000
        !insertmacro molKillApp
        Sleep 500
        !insertmacro molFindApp $0
        ${if} $0 == 0
          DetailPrint `"${PRODUCT_NAME}" kapanması bekleniyor.`
          ${if} $1 > 2
            MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "$(appCannotBeClosed)" /SD IDCANCEL IDRETRY mol_app_loop
            Quit
          ${endIf}
          Sleep 2000
          Goto mol_app_loop
        ${endIf}
      ${endIf}
  ${endIf}
  mol_app_gone:
  Pop $2
  Pop $1
  Pop $0
  !ifndef BUILD_UNINSTALLER
    !insertmacro molPrepareOldUninstall
  !endif
!macroend

; Eski sürümün kaldırıcısı çalışmadan hemen önce (yalnızca kurulum programı)
!macro molPrepareOldUninstall
  ; Eski kaldırıcı kurulum klasörünü bütünüyle siler: kullanıcının oraya koyduğu dosyalar önce yanına taşınır
  !insertmacro molKeepUserFiles "Korunan-MolView-verileri"
  Push $0
  Push $1
  Push $2
  StrCpy $molUninstTemp ""
  ; a) Bu program ya da geçici klasörü yolu kurulum klasörünün adıyla başlayan bir yerdeyse (0.31–0.32.0
  ;    D:\MolView-guncelleme'ye indiriyordu) eski kaldırıcının denetimi bu programı kapatır: eski kaldırıcı
  ;    çalıştırılmaz, yeni dosyalar eskilerinin üzerine yazılır.
  StrLen $0 $INSTDIR
  StrCpy $1 $EXEPATH $0
  StrCpy $2 $PLUGINSDIR $0
  ${if} $1 == $INSTDIR
  ${orIf} $2 == $INSTDIR
    DetailPrint "Eski sürümün dosyaları yerinde güncelleniyor."
    DeleteRegValue SHELL_CONTEXT "${UNINSTALL_REGISTRY_KEY}" UninstallString
    !ifdef UNINSTALL_REGISTRY_KEY_2
      DeleteRegValue SHELL_CONTEXT "${UNINSTALL_REGISTRY_KEY_2}" UninstallString
    !endif
  ${else}
    ; b) Kurulum başka sürücüdeyse eski kaldırıcının geçici klasörü de o sürücüde olsun (ortam değişkeni
    ;    alt sürece geçer). Ad kurulum klasörünün adıyla başlamaz.
    StrCpy $0 $INSTDIR 2
    StrCpy $1 $TEMP 2
    StrCpy $2 $0 1 1
    ${if} $2 == ":"
    ${andIf} $0 != $1
      GetFullPathName $1 "$INSTDIR\.."
      StrCpy $2 $1 1 -1
      ${if} $2 == "\"
        StrCpy $1 $1 -1
      ${endif}
      StrCpy $1 "$1\Gecici-MolView-kurulum"
      ClearErrors
      CreateDirectory $1
      ClearErrors
      FileOpen $2 "$1\yazma-denemesi.tmp" w
      ${ifNot} ${Errors}
        FileClose $2
        Delete "$1\yazma-denemesi.tmp"
        StrCpy $molUninstTemp $1
        ReadEnvStr $molOldTemp TEMP
        ReadEnvStr $molOldTmp TMP
        System::Call 'kernel32::SetEnvironmentVariable(t "TEMP", t "$1")'
        System::Call 'kernel32::SetEnvironmentVariable(t "TMP", t "$1")'
        DetailPrint "Eski sürüm kaldırılırken geçici klasör: $1"
      ${endIf}
      ClearErrors
    ${endIf}
  ${endIf}
  Pop $2
  Pop $1
  Pop $0
!macroend

; electron-builder bu makro tanımlıyken kendi denetimlerini atlar: aynılarını önce burada yapıyoruz.
; Eski sürüm kaldırıldıktan sonra, uygulama dosyaları açılmadan hemen önce çalışır.
!macro customUnInstallCheck
  IfErrors 0 mol_uninst_ok
    DetailPrint `Uninstall was not successful. Not able to launch uninstaller!`
    Goto mol_uninst_done
  mol_uninst_ok:
  ${if} $R0 != 0
    MessageBox MB_OK|MB_ICONEXCLAMATION "$(uninstallFailed): $R0"
    DetailPrint `Uninstall was not successful. Uninstaller error code: $R0.`
    ; eski sürüm yerinde kaldı: taşınan kullanıcı dosyaları geri konur
    !insertmacro molRestoreUserFiles
    SetErrorLevel 2
    Quit
  ${endif}
  mol_uninst_done:
  !insertmacro molTempOnInstallDrive
!macroend

!macro molTempOnInstallDrive
  StrCpy $molOrigPluginsDir ""
  StrCpy $molTempDir ""
  Push $0
  Push $1
  Push $2
  StrCpy $0 $INSTDIR 2
  StrCpy $1 $PLUGINSDIR 2
  StrCpy $2 $0 1 1
  ; yalnızca harfli sürücüye kurulumda ve geçici klasör başka sürücüdeyse
  ${if} $2 == ":"
  ${andIf} $0 != $1
    GetFullPathName $1 "$INSTDIR\.."
    StrCpy $2 $1 1 -1
    ${if} $2 == "\"
      StrCpy $1 $1 -1
    ${endif}
    StrCpy $1 "$1\MolView-kurulum-gecici"
    Call molTryTempDir
    ${if} $molTempDir == ""
      StrCpy $1 "$0\MolView-kurulum-gecici"
      Call molTryTempDir
    ${endif}
    ${if} $molTempDir != ""
      CopyFiles /SILENT "$PLUGINSDIR\*.*" $molTempDir
      StrCpy $molOrigPluginsDir $PLUGINSDIR
      UnsafeStrCpy $PLUGINSDIR $molTempDir
      DetailPrint "Geçici kurulum dosyaları: $molTempDir"
    ${endif}
  ${endif}
  Pop $2
  Pop $1
  Pop $0
  ClearErrors
!macroend

; $1 klasörünü oluşturur ve yazılabiliyorsa $molTempDir'e koyar.
!macro molTryTempDirFn
  Function molTryTempDir
    Push $2
    ClearErrors
    CreateDirectory $1
    ClearErrors
    FileOpen $2 "$1\yazma-denemesi.tmp" w
    IfErrors mol_try_end
      FileClose $2
      Delete "$1\yazma-denemesi.tmp"
      StrCpy $molTempDir $1
    mol_try_end:
    ClearErrors
    Pop $2
  FunctionEnd
!macroend
!ifndef BUILD_UNINSTALLER
  !insertmacro molTryTempDirFn
!endif

!macro customInstall
  ; yeni sürüm yerleşti: güncelleme öncesinde taşınan kullanıcı dosyaları kurulum klasörüne geri konur
  !insertmacro molRestoreUserFiles
  ; dosyalar yerleşti: geçici klasörü eski yerine döndür (sonraki eklentiler oradaki yüklü kopyaları kullanır)
  ${if} $molOrigPluginsDir != ""
    UnsafeStrCpy $PLUGINSDIR $molOrigPluginsDir
    RMDir /r $molTempDir
    ClearErrors
  ${endif}
  ${if} $molUninstTemp != ""
    ; Ortam değişkenleri eski hâline: kurulumdan sonra açılan MolView silinen klasörü geçici klasör sanmasın
    ${if} $molOldTemp != ""
      System::Call 'kernel32::SetEnvironmentVariable(t "TEMP", t "$molOldTemp")'
    ${else}
      System::Call 'kernel32::SetEnvironmentVariable(t "TEMP", t "$TEMP")'
    ${endif}
    ${if} $molOldTmp != ""
      System::Call 'kernel32::SetEnvironmentVariable(t "TMP", t "$molOldTmp")'
    ${else}
      System::Call 'kernel32::SetEnvironmentVariable(t "TMP", t "$TEMP")'
    ${endif}
    RMDir /r $molUninstTemp
    ClearErrors
  ${endif}
  ${ifNot} ${isUpdated}
    ${ifNot} ${Silent}
      ; Önce uygulamaya sor: eksik model var mı? (Hafif ya da başka bir model zaten varsa yeniden indirilmez)
      ; Çıkış kodu: 0 eksik yok, 1 Belge araması, 2 Çok hızlı model, 3 ikisi.
      Push $0
      Push $1
      ClearErrors
      ExecWait '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --mol-denetle' $0
      IfErrors mol_skip
      StrCpy $1 ""
      ${if} $0 == 1
        StrCpy $1 "Belge araması (yaklaşık 0,6 GB)"
      ${elseIf} $0 == 2
        StrCpy $1 "Çok hızlı model (yaklaşık 1,3 GB)"
      ${elseIf} $0 == 3
        StrCpy $1 "Çok hızlı model ve Belge araması (yaklaşık 1,9 GB)"
      ${endIf}
      StrCmp $1 "" mol_skip
      MessageBox MB_YESNO|MB_ICONQUESTION "Mol yapay zekâ için $1 şimdi indirilsin mi?$\r$\n$\r$\nModeller MolView'in kurulu olduğu sürücüye ($INSTDIR yanındaki MolView-modeller klasörü) iner. İndirme bitince kurulum tamamlanır ve Mol hemen kullanılabilir.$\r$\n$\r$\nHayır derseniz Mol penceresinden daha sonra indirebilirsiniz." /SD IDNO IDNO mol_skip
        DetailPrint "Mol yapay zekâ modelleri indiriliyor…"
        ExecWait '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --mol-kurulum'
      mol_skip:
      ClearErrors
      Pop $1
      Pop $0
    ${endIf}
  ${endIf}
!macroend

; Bitiş sayfası: elle kurulumda "MolView'u çalıştır" seçeneğiyle her zamanki gibi; uygulama içinden
; güncellemede (--updated) sayfa atlanır ve MolView hemen yeniden açılır.
!macro customFinishPage
  Function StartApp
    ${if} ${isUpdated}
      StrCpy $1 "--updated"
    ${else}
      StrCpy $1 ""
    ${endif}
    ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" "$1"
  FunctionEnd

  Function molFinishPre
    ${if} ${isUpdated}
      Call StartApp
      Abort
    ${endif}
  FunctionEnd

  !define MUI_FINISHPAGE_RUN
  !define MUI_FINISHPAGE_RUN_FUNCTION "StartApp"
  !define MUI_PAGE_CUSTOMFUNCTION_PRE molFinishPre
  !insertmacro MUI_PAGE_FINISH
!macroend

; Kaldırma (güncelleme değil): kurulum klasöründeki kullanıcı dosyaları silinmez, yanındaki
; MolView-kullanici-verileri klasörüne taşınır. Uygulama verileri (%APPDATA%\MolView) zaten silinmez.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    !insertmacro molKeepUserFiles "MolView-kullanici-verileri"
    ${if} $molKeepDir != ""
      DetailPrint "Kurulum klasöründeki kullanıcı dosyaları silinmedi: $molKeepDir"
    ${endIf}
  ${endIf}
!macroend

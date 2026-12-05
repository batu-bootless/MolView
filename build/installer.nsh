; MolView kurulum programı eklentisi (electron-builder NSIS).
;
; 1) Geçici dosyalar kurulum sürücüsünde: kurulum programı uygulama paketini önce Windows'un geçici
;    klasörüne (C:) yazıp orada açar, sonra kurulum klasörüne kopyalar. D:'ye kurulumda bu, C:'de
;    birkaç GB boş alan isterdi. Paket açılmadan hemen önce geçici klasör kurulum sürücüsüne
;    (<kurulum klasörünün üstü>\MolView-kurulum-gecici, olmazsa <sürücü>\MolView-kurulum-gecici)
;    taşınır; dosyalar yerleşince eski yerine döner ve bu klasör silinir.
; 2) Yeni kurulumda (güncelleme değil, sessiz kurulum değil) Mol yapay zekâ modellerini de indirmeyi
;    önerir. İndirmeyi uygulamanın kendisi yapar: MolView.exe --mol-kurulum küçük bir ilerleme
;    penceresi açar (çok bağlantılı, kaldığı yerden sürer); modeller kurulum sürücüsüne iner.

!ifndef BUILD_UNINSTALLER
  Var molOrigPluginsDir
  Var molTempDir
!endif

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
  ; dosyalar yerleşti: geçici klasörü eski yerine döndür (sonraki eklentiler oradaki yüklü kopyaları kullanır)
  ${if} $molOrigPluginsDir != ""
    UnsafeStrCpy $PLUGINSDIR $molOrigPluginsDir
    RMDir /r $molTempDir
    ClearErrors
  ${endif}
  ${ifNot} ${isUpdated}
    ${ifNot} ${Silent}
      MessageBox MB_YESNO|MB_ICONQUESTION "Mol yapay zekâ için Çok hızlı model ve Belge araması da şimdi indirilsin mi?$\r$\n$\r$\nYaklaşık 1,9 GB indirilir; modeller MolView'in kurulu olduğu sürücüye ($INSTDIR yanındaki MolView-modeller klasörü) iner. İndirme bitince kurulum tamamlanır ve Mol hemen kullanılabilir.$\r$\n$\r$\nHayır derseniz Mol penceresinden daha sonra indirebilirsiniz." /SD IDNO IDNO mol_skip
        DetailPrint "Mol yapay zekâ modelleri indiriliyor…"
        ExecWait '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --mol-kurulum'
      mol_skip:
    ${endIf}
  ${endIf}
!macroend

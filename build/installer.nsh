; MolView kurulum programı eklentisi (electron-builder NSIS).
; Yeni kurulumda (güncelleme değil, sessiz kurulum değil) Mol yapay zekâ modellerini de indirmeyi önerir.
; İndirmeyi uygulamanın kendisi yapar: MolView.exe --mol-kurulum küçük bir ilerleme penceresi açar
; (çok bağlantılı, kaldığı yerden sürer, sistem vekil sunucu ayarlarına uyar); kurulum bitmesini bekler.
; Pencere kapatılırsa ya da indirme yarıda kalırsa MolView açıldığında arka planda kendiliğinden sürer.

!macro customInstall
  ${ifNot} ${isUpdated}
    ${ifNot} ${Silent}
      MessageBox MB_YESNO|MB_ICONQUESTION "Mol yapay zekâ için Hafif model ve Belge araması da şimdi indirilsin mi?$\r$\n$\r$\nYaklaşık 3,2 GB indirilir; modeller MolView'in kurulu olduğu sürücüde tutulur. İndirme bitince kurulum tamamlanır ve Mol hemen kullanılabilir.$\r$\n$\r$\nHayır derseniz Mol penceresinden daha sonra indirebilirsiniz." /SD IDNO IDNO mol_skip
        DetailPrint "Mol yapay zekâ modelleri indiriliyor…"
        ExecWait '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --mol-kurulum'
      mol_skip:
    ${endIf}
  ${endIf}
!macroend

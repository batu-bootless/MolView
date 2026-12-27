# Hesap özellikleri: kapsam denetimi

Geliştirici belgesi. Her satır bir özelliği, uygulamadaki yerini ve onu sınayan testleri verir.
`tests/unit/calc-coverage.test.js` bu dosyadaki test adlarının gerçekten var olduğunu denetler; test adı değişirse burası da değişmelidir.

Test yazımı: `test_dosya.Sınıf.test_ad` motor testi (`engines/tests/`), `birim/dosya › ad başı` birim testi (`tests/unit/`), `ekran/dosya › ad başı` uçtan uca test (`tests/e2e/`).

Durum: ✔ var · ≈ yakın karşılık (farkı yazılı) · ✘ kapsam dışı (nedeni yazılı)

## 1. Yöntemler

| Kod | Özellik | Uygulamadaki karşılığı | Durum | Örnek | Testler |
|---|---|---|---|---|---|
| G-M01 | Moleküler mekanik (Amber, Dreiding, UFF) | Yöntem: GFN-FF (bütün periyodik tablo); yerleşik kuvvet alanı (motor gerekmez) | ≈ başka kuvvet alanı | benzen, GFN-FF | `test_f2_engines.Jobs.test_gfnff_benzene_internal_and_native`<br>`test_f3_freq.SemiEmpirical.test_gfnff_and_pm7` |
| G-M02 | Yarı ampirik: AM1, PM3, PM6, PM7 | Yöntem: AM1, PM3, PM6, PM6-D3H4, PM7, RM1 | ✔ | su, PM7 oluşum ısısı | `test_f2_engines.SemiEmpirical.test_pm7_heat_of_formation`<br>`test_f2_engines.Jobs.test_pm7_native_opt` |
| G-M03 | Yoğunluk işlevselli sıkı bağlanma | Yöntem: GFN1, GFN2 | ≈ başka parametre kümesi | su, GFN2 iyileştirme + frekans | `test_f2_engines.SemiEmpirical.test_gfn2_library_vs_binary`<br>`test_f3_freq.SemiEmpirical.test_gfn2_water_opt_freq_chain` |
| G-M04 | ZINDO uyarılmış durumları | İş türü: Uyarılmış durumlar, TDA + küçük temel set | ≈ yarı ampirik yerine TDA | benzen S₁, TDA | `test_f8_td.BenzeneTests.test_tda_s1` |
| G-M05 | HF: RHF, UHF, ROHF | Yöntem: HF; Gelişmiş › Referans | ✔ | OH radikali RO ve U | `test_f2_engines.AbInitio.test_hf_sto3g_reference`<br>`test_f2_engines.AbInitio.test_open_shell`<br>`test_f15.AdvancedOptions.test_restricted_open_shell` |
| G-M06 | DFT: LDA … çift melez | Yöntem: DFT; fonksiyonel listesi ve "Özel (ad yazın)" | ✔ | su PBE0; H₂O₂ altı çift melez | `test_f2_engines.AbInitio.test_dft_matches_direct_call`<br>`test_f15.DoubleHybrid.test_energies`<br>`birim/calc-setup › veri: fonksiyonel tablosu sürücüyle aynı`<br>`birim/calc-f15 › çift melez` |
| G-M07 | Ampirik dispersiyon | Dispersiyon: D3(0), D3(BJ), D4 | ✔ | H₂O₂, PBE | `test_f2_engines.Dispersion.test_d3bj_matches_library`<br>`test_f15.AdvancedOptions.test_dispersion_models` |
| G-M08 | MP2 ve üstü | Yöntem: MP2, RI-MP2, SCS-MP2 | ✔ MP2; ✘ MP3 ve üstü | su, def2-SVP | `test_f11_corr.Correlated.test_mp2_family`<br>`test_f11_corr.Correlated.test_gradients` |
| G-M09 | Bağlaşık kümeler | Yöntem: CCSD, CCSD(T) | ✔; ✘ QCISD, BD | su, CCSD(T) | `test_f11_corr.Correlated.test_water_ccsd_t`<br>`test_hiz.CoupledCluster.test_energies_match_library` |
| G-M10 | CIS, CIS(D) | Uyarılmış durumlar: HF + TDA (CIS), ADC(2), ADC(3) | ✔; ≈ CIS(D) yerine ADC | su, ADC(3) | `test_f8_td.CorrelatedTests.test_adc2_matches_direct`<br>`test_f15.AdvancedOptions.test_higher_algebraic_diagrammatic` |
| G-M11 | TD-HF, TD-DFT, TDA; tekli ve üçlü | Uyarılmış durumlar bölümü | ✔ | formaldehit n→π* | `test_f8_td.TDDFTTests.test_matches_direct_engine`<br>`test_hiz.ExcitedStates.test_all_roots_found_against_full_diagonalisation`<br>`ekran/calc-td › dikey uyarılmalar` |
| G-M12 | EOM-CCSD | Uyarılmış durumlar: EOM-CCSD; İyonlaşma ve elektron ilgisi: EOM-IP/EA | ✔ | etilen, su | `test_f8_td.CorrelatedTests.test_ethylene_eom_ccsd`<br>`test_f11_tasks.Ionization.test_water` |
| G-M13 | SAC-CI | — | ✘ yerine EOM-CCSD ve ADC | — | — |
| G-M14 | CASSCF, ikinci derece düzeltme, RASSCF | İş türü: CASSCF / NEVPT2 (CASCI, durum ortalaması, gradyan) | ✔; ≈ RASSCF yok | H₂ ayrışması | `test_f11_corr.MultiReference.test_h2_dissociation`<br>`test_f11_corr.MultiReference.test_nevpt2_direct`<br>`test_f11_corr.MultiReference.test_state_average`<br>`ekran/calc-corr › aktif uzay` |
| G-M15 | GVB | — | ✘ CASSCF kapsar | — | — |
| G-M16 | OVGF, EPT | İş türü: İyonlaşma ve elektron ilgisi (EOM-IP/EA, ΔSCF, Koopmans) | ≈ | su, IP ve EA | `test_f11_tasks.Ionization.test_water`<br>`test_f11_tasks.Ionization.test_augmented_first_ip_and_radical` |
| G-M17 | Bileşik yöntemler (CBS, G1–G4, W1) | İş türü: Bileşik enerji (CBS); atomlaşma yoluyla oluşum ısısı | ≈ açık tarif; ✘ birebir tarifler | su; etanol | `test_f11_tasks.Composite.test_formulas`<br>`test_f11_tasks.Composite.test_water`<br>`ekran/calc-corr › bileşik enerji` |
| G-M18 | ONIOM | Katmanlar kutusu (2–3 katman, mekanik ve elektronik gömme) | ✔ | etanol; protein cebi | `test_f12_oniom.Layers.test_same_level_equals_full_calculation`<br>`test_f12_oniom.Layers.test_gradient_matches_numeric`<br>`ekran/calc-layers › protein cebinden küme` |
| G-M19 | Harici program | Kurulum › Harici programla çalıştır (Ayarlar içinde program yolu verilince) | ✔ | su, örnek çıktı | `birim/qm-jobs › harici program: girdi yazılır`<br>`ekran/calc-io › harici programla çalıştırma` |
| G-M20 | Periyodik hesap (1B, 2B, 3B) | İş türü: Kristal (bant yapısı, DOS); hal denklemi, gevşetme, katman ve zincir | ✔ | silisyum, grafen, demir, nanotüp | `test_f13_pbc.Jobs.test_silicon`<br>`test_f13_pbc.Jobs.test_graphene`<br>`test_f13_pbc.Jobs.test_iron`<br>`ekran/calc-pbc › bantlar` |
| G-M21 | Göreli yöntemler | Göreli etkiler: X2C; ECP temel setleri | ✔ | argon, X2C | `test_f11_corr.Relativistic.test_x2c`<br>`test_f2_engines.AbInitio.test_ecp_heavy_element` |
| G-M22 | ECP, kendi temel seti | Temel set › Kendi temel setim (iki biçim, ECP metni) | ✔ | su, metin temel set | `test_f11_corr.UserBasis.test_formats`<br>`test_f11_corr.UserBasis.test_ecp_text_and_errors`<br>`birim/calc-corr › temel set metni` |
| G-M23 | Yoğunluk uydurma | Gelişmiş › Yoğunluk uydurma (varsayılan açık) | ✔ | küçük moleküller, kütüphaneyle fark | `test_hiz.Scf.test_energy_and_gradient_match_library`<br>`test_hiz.Scope.test_minimal_auxiliary_radii` |

## 2. İş türleri

| Kod | Özellik | Uygulamadaki karşılığı | Durum | Örnek | Testler |
|---|---|---|---|---|---|
| G-J01 | SP | Tek nokta enerji | ✔ | su, HF/STO-3G | `test_f2_engines.Jobs.test_hf_single_point_job`<br>`ekran/calc › iş gönderilir` |
| G-J02 | Opt: CalcFC, CalcAll, ReadFC | Geometri iyileştirme; Gelişmiş › Başlangıç Hessian'ı (model, başta, aralıkla, önceki hesaptan) | ✔ | H₂O₂, dört seçenek | `test_f2_engines.Jobs.test_dft_opt_matches_direct_optimizer`<br>`test_f15.StartingHessian.test_opt`<br>`test_f15.FromEarlierJob.test_hessian`<br>`ekran/calc-freq › başlangıç Hessian` |
| G-J03 | Kısıtlı iyileştirme | Kısıtlar bölümü (uzaklık, açı, dihedral, atom dondurma) | ✔ | donmuş açı ve atom | `test_f7_paths.ConstrainedOptTests.test_frozen_angle_and_atom`<br>`test_f7_paths.ConstraintTests.test_validation` |
| G-J04 | Geçiş durumu | İş türü: Geçiş durumu | ✔ | HCN → HNC | `test_f7_paths.TransitionStateTests.test_hcn_hnc_dft`<br>`test_hiz.Geometry.test_transition_state_renews_a_stalled_hessian` |
| G-J05 | QST2, QST3 | İş türü: İki uçtan geçiş durumu (ürün ve isteğe bağlı ara yapı) | ✔ | HCN → HNC bandı | `test_f7_paths.TransitionStateTests.test_neb_matches_ts`<br>`test_f7_paths.IdppTests.test_endpoints_and_distances`<br>`test_hiz.Geometry.test_learned_band` |
| G-J06 | Konik kesişim | Uyarılmış durumlar: Konik kesişim (penaltılı en küçükleme) | ≈ penaltı yöntemi | iki durumlu model | `test_f8_td.PenaltyTests.test_meci_penalty_derivatives`<br>`birim/calc-excited › stepOptions ve buildSpec` |
| G-J07 | Freq | Frekans; İyileştirme + frekans | ✔ | su, benzen | `test_f3_freq.AnalyticHessian.test_dft_frequencies_match_direct`<br>`test_f3_freq.AnalyticHessian.test_numeric_matches_analytic` |
| G-J08 | IRC | İş türü: Tepkime yolu (IRC), iki yön | ✔ | HCN → HNC | `test_f7_paths.TransitionStateTests.test_hcn_hnc_dft`<br>`ekran/calc-paths › IRC ve MD` |
| G-J09 | IRCMax | Tarama tepesinden geçiş durumu işi | ≈ | etan taraması | `ekran/calc-paths › 1B tarama` |
| G-J10 | Rijit tarama | Tarama › Rijit, 1B ve 2B | ✔ | etan | `test_f7_paths.ScanTests.test_ethane_rigid_and_relaxed`<br>`test_f7_paths.ScanTests.test_two_dimensional` |
| G-J11 | Gevşek tarama | Tarama › Gevşek, 1B ve 2B | ✔ | etan | `test_f7_paths.ScanTests.test_ethane_rigid_and_relaxed`<br>`ekran/calc-paths › 2B tarama` |
| G-J12 | Polar: α, β, γ | İş türü: Kutuplanabilirlik (statik, dinamik) | ✔ | su | `test_f4_props.Polar.test_hf_beta_finite_field_equals_analytic`<br>`test_hiz.Response.test_polarizability_matches_library`<br>`ekran/calc-elec › Kutuplanabilirlik iş türü` |
| G-J13 | Stable | İş türü: Kararlılık analizi (kararlı çözüme geçiş) | ✔ | uzatılmış H₂ | `test_f4_props.Stability.test_stretched_h2_switches_to_uhf`<br>`test_hiz.Response.test_stability_verdicts` |
| G-J14 | Volume | Özellikler › Moleküler hacim | ✔ | su | `test_f4_props.Volume.test_reproducible_and_matches_grid` |
| G-J15 | Force | Tek nokta › Kuvvetler | ✔ | su | `test_f2_engines.AbInitio.test_gradient_numerical` |
| G-J16 | BOMD | İş türü: Moleküler dinamik (NVE, NVT) | ✔ | su | `test_f7_paths.DynamicsTests.test_nve_energy_conservation`<br>`test_f7_paths.DynamicsTests.test_multiple_time_steps`<br>`test_f7_paths.DynamicsTests.test_csvr_temperature` |
| G-J17 | ADMP | — | ✘ Born–Oppenheimer dinamiği aynı amaca hizmet eder | — | — |
| G-J18 | Counterpoise | İş türü: Etkileşim enerjisi (BSSE) | ✔ | su ikilisi | `test_f11_tasks.Counterpoise.test_water_dimer`<br>`test_f11_tasks.Counterpoise.test_corrected_optimisation`<br>`ekran/calc-corr › BSSE` |
| G-J19 | Guess: Mix, Fragment, Read | Gelişmiş › İlk tahmin (karıştırma, önceki hesaptan); İş türü: Kırık simetri (J), parçalardan | ✔ | H₂O₂: küçük temel setten büyüğe | `test_f2_engines.AbInitio.test_mix_guess_breaks_symmetry`<br>`test_f15.FromEarlierJob.test_orbitals`<br>`test_f11_tasks.BrokenSymmetry.test_h2` |
| G-J20 | Önceki hesaptan geometri ve yoğunluk; yeniden başlatma | Sonuç › Kuruluma al; İlk tahmin: Önceki hesaptan; Sürdür | ✔ | yarıda kalan iş | `birim/qm-jobs › çökme sonrası açılış`<br>`birim/qm-jobs › başlangıç orbitalleri`<br>`ekran/calc › süren hesap iptal edilir` |
| G-J21 | Çok adımlı iş | Adım zinciri (iyileştirme → frekans → özellik) | ✔ | iyileştirme, ardından tek nokta | `test_f2_engines.Jobs.test_chain_opt_then_sp_reuses_density`<br>`birim/qm-jobs › sürdürmede tamamlanmış adımlar atlanır` |
| G-J22 | Dış elektrik alanı | Gelişmiş › Dış elektrik alanı | ✔ | su | `test_f4_props.Field.test_gradient_matches_finite_difference`<br>`test_f4_props.Field.test_dipole_is_minus_energy_derivative` |
| G-J23 | Dış nokta yükler | Dış nokta yükler bölümü | ✔ | su + yükler | `test_f12_oniom.PointCharges.test_analytic_hessian`<br>`test_f12_oniom.PointCharges.test_magnetic_response_includes_charges`<br>`test_f12_oniom.PointCharges.test_energy_and_gradient`<br>`birim/calc-layers › dış nokta yükler` |
| G-J24 | Simetri | Kurucu › Simetri kartı; frekans ve termokimyada simetri sayısı | ✔ | on iki molekül | `birim/symmetry › nokta grubu: on iki molekül`<br>`test_f3_freq.Thermo.test_symmetry_numbers` |
| G-J25 | Izgara ve SCF ayarları | Gelişmiş: tümlev ızgarası, yakınsama, döngü, seviye kaydırma, ikinci derece çözücü, Fermi bulanıklaştırma | ✔ | su; uzatılmış H₂ | `test_f15.AdvancedOptions.test_scf_controls`<br>`test_f15.AdvancedOptions.test_fermi_smearing` |
| G-J26 | Sıcaklık, basınç, izotop | Termokimya sekmesi ve kurulum | ✔ | D₂O | `test_f3_freq.Isotopes.test_d2o_frequencies`<br>`birim/calc-vib › termokimya: izotop değişikliği`<br>`ekran/calc-freq › Termokimya` |

## 3. Özellikler

| Kod | Özellik | Uygulamadaki karşılığı | Durum | Örnek | Testler |
|---|---|---|---|---|---|
| G-P01 | IR şiddetleri | Frekans › Titreşimler | ✔ | su | `test_f3_freq.AnalyticHessian.test_rhf_hessian_and_apt_match_direct`<br>`test_f3_freq.Harmonic.test_ir_unit_constant` |
| G-P02 | Raman; lazer dalga boyunda da | Frekans › Raman, Lazer dalga boyu | ✔ | su | `test_f3_freq.Raman.test_water_activities`<br>`test_hiz.Response.test_raman_field_derivative_matches_mode_displacement`<br>`test_roa.Job.test_raman_with_laser_only` |
| G-P03 | VCD | Frekans › VCD | ✔ | H₂O₂, metiloksiran | `test_f14_vib.Vcd.test_published`<br>`test_f14_vib.Vcd.test_numeric`<br>`ekran/calc-anharm › VCD` |
| G-P04 | ROA (geri, ileri ve dik saçılma) | Frekans › ROA | ✔ | metiloksiran | `test_roa.Activities.test_enantiomer_changes_sign`<br>`test_roa.Activities.test_origin_does_not_matter`<br>`test_roa.Activities.test_two_separated_groups`<br>`birim/calc-vib › ROA`<br>`ekran/calc-anharm › Raman lazeri ve ROA` |
| G-P05 | Termokimya | Termokimya sekmesi (harmonik ve yarı harmonik entropi) | ✔ | su, argon | `test_f3_freq.Thermo.test_matches_direct_rrho_and_qrrho`<br>`test_f3_freq.Thermo.test_water_standard_entropy` |
| G-P06 | Engelli dönücü | Tarama sonucu › Engelli dönücü | ✔ | üç katlı potansiyel | `birim/thermo › hinderedRotor`<br>`birim/calc-paths › rotorFromScan` |
| G-P07 | Anharmonik (VPT2); IR ve Raman şiddetleri | İş türü: Anharmonik titreşim (üçüncü ve dördüncü türevler aynı düzeyde, küçük temel setle ya da GFN2 ile) | ✔ | su, CO₂ | `test_f14_vib.Model.test_second_order`<br>`test_f14_vib.Model.test_resonance`<br>`test_f14_vib.Jobs.test_water_vpt2`<br>`test_f14_vib.Jobs.test_lower_level_field`<br>`test_f14_vib.Jobs.test_raman` |
| G-P08 | Titreşim–dönme sabitleri | Anharmonik › Dönme sabitleri | ✔ | su | `test_f14_vib.Jobs.test_water_vpt2`<br>`ekran/calc-anharm › anharmonik` |
| G-P09 | Vibronik (FC, HT, FCHT) | İş türü: Vibronik spektrum | ✔ | formaldehit | `test_f14_vib.Vibronic.test_poisson`<br>`test_f14_vib.Vibronic.test_two_ways`<br>`test_f14_vib.Jobs.test_excited`<br>`ekran/calc-anharm › vibronik` |
| G-P10 | Rezonans Raman | — | ✘ yanıt tensörleri yok | — | — |
| G-P11 | Yol boyunca yansıtılmış frekans | IRC › Yol boyunca frekans | ✔ | HCN → HNC yolu | `test_f7_paths.ProjectedFrequencyTests.test_gradient_projection_removes_one_mode` |
| G-P12 | Mod seçimi ve dışa aktarma | Titreşimler › tablo, CSV, Hessian dosyası | ✔ | su | `birim/calc-vib › mod tablosu`<br>`birim/qm-io › dışa aktarma: ara dosyaya hessian.npy` |
| G-P13 | NMR perdeleme (GIAO) | İş türü: NMR | ✔ | benzen, metan | `test_f9_mag.Shielding.test_gauge_invariance_all_functional_kinds`<br>`test_f9_mag.ShiftRanges.test_benzene`<br>`test_hiz.Magnetic.test_shielding_and_couplings_match_library` |
| G-P14 | CSGT, IGAIM | — | ≈ GIAO yeterli | — | — |
| G-P15 | Spin–spin eşleşmesi | NMR › J eşleşmeleri | ✔ | etilen, su | `test_f9_mag.Couplings.test_fermi_contact_against_finite_field`<br>`test_f9_mag.ShiftRanges.test_ethylene_vicinal_couplings` |
| G-P16 | Manyetik duygunluk | NMR › Manyetik duygunluk | ✔ | benzen | `test_f9_mag.Properties.test_benzene_nics_and_susceptibility` |
| G-P17 | EPR: g ve A | İş türü: EPR (g, A, spektrum) | ✔ | CO⁺, NO₂, metil radikali | `test_f9_mag.Epr.test_co_cation_experiment`<br>`test_f9_mag.Epr.test_no2_experiment`<br>`ekran/calc-nmr › EPR` |
| G-P18 | Mulliken, Löwdin yükleri | Yükler sekmesi | ✔ | su | `test_f4_props.Charges.test_mulliken_lowdin_match_direct` |
| G-P19 | Hirshfeld, CM5 | Özellikler › Yükler | ✔ | su | `test_f4_props.Charges.test_hirshfeld_and_cm5_match_direct` |
| G-P20 | ESP yükleri (MK, CHelpG) | Özellikler › MK, CHelpG, RESP | ✔ | su | `test_f4_props.Charges.test_esp_fit_dipole`<br>`test_f4_props.Charges.test_esp_potential_matches_direct` |
| G-P21 | NBO | Özellikler › Doğal yükler, IBO, Wiberg ve Mayer bağ mertebeleri | ≈ ikinci derece etkileşim tablosu yok | su, N₂ | `test_f4_props.Charges.test_npa_matches_direct_nao`<br>`test_f4_props.Bonds.test_ibo_lewis_structures` |
| G-P22 | NTO, geçiş ve fark yoğunluğu | Uyarılmış durumlar › NTO, Δρ, Geçiş düğmeleri | ✔ | formaldehit | `test_f8_td.TDDFTTests.test_nto_files`<br>`test_f8_td.TDDFTTests.test_density_cubes` |
| G-P23 | Çekirdekte alan ve alan gradyanı | NMR ve EPR › Dört kutup eşleşmesi (C_Q, η) | ✔ | su | `test_f9_mag.Properties.test_efg_water`<br>`test_f9_mag.Properties.test_efg_against_field_of_charges` |
| G-P24 | Çok kutuplar | Elektrik sekmesi | ✔ | CO₂, su | `test_f4_props.Multipoles.test_matches_numeric_integration`<br>`test_f4_props.Multipoles.test_co2_quadrupole` |
| G-P25 | Optik dönme (ORD) | Kutuplanabilirlik › Optik dönme | ✔ | (S)-metiloksiran | `test_f15.OpticalRotation.test_published`<br>`test_f15.OpticalRotation.test_invariance`<br>`ekran/calc-elec › Optik dönme` |
| G-P26 | ECD | Uyarılmış durumlar › ECD | ✔ | ayna eşleri | `test_f8_td.ECDTests.test_enantiomers_opposite_rotatory_strengths`<br>`ekran/calc-td › ECD` |
| G-P27 | Uyarılmış durum iyileştirme ve frekans | Hedef: Durum iyileştirme; vibronik spektrumun Hessian modelleri uyarılmış durum frekanslarını verir | ✔ | formaldehit S₁ | `test_f8_td.ExcitedOptTests.test_formaldehyde_s1_pyramidal`<br>`test_f14_vib.Jobs.test_excited` |
| G-P28 | Emisyon, Stokes kayması | Şablon: Emisyon | ✔ | formaldehit S₁ | `test_f8_td.ExcitedOptTests.test_formaldehyde_s1_pyramidal`<br>`ekran/calc-td › S1 iyileştirmesi` |
| G-P29 | Spin–yörünge eşleşmesi | Uyarılmış durumlar › Spin–yörünge eşleşmesi (TDA) | ✔ | formaldehit, argon | `test_f15.SpinOrbit.test_formaldehyde`<br>`test_f15.SpinOrbit.test_argon_levels`<br>`ekran/calc-td › spin–yörünge` |
| G-P30 | ⟨S²⟩, spin yoğunluğu | Özet; Yüzeyler › Spin yoğunluğu | ✔ | açık kabuklu moleküller | `test_f4_props.Cubes.test_unrestricted_orbitals_and_spin`<br>`test_f2_engines.AbInitio.test_open_shell` |
| G-P31 | Dalga işlevi dosyaları | Dışa aktar › orbital dosyası, .wfn, ara dosya | ✔ | su | `birim/qm-io › ilkel açılımlı dosya yaz`<br>`birim/qm-io › orbital dosyası yaz` |
| G-P32 | Tepkinlik tanımlayıcıları | Özellikler › Kavramsal DFT | ✔ | su | `test_f4_props.ConceptualDFT.test_descriptors_match_delta_scf` |

## 4. Çözücü

| Kod | Özellik | Uygulamadaki karşılığı | Durum | Örnek | Testler |
|---|---|---|---|---|---|
| G-S01 | IEF-PCM | Çözücü modeli: PCM | ✔ | su | `test_f3_freq.Solvent.test_pcm_matches_direct`<br>`test_hiz.Hessian.test_solvent_matches_numerical_derivative` |
| G-S02 | C-PCM | Çözücü modeli: C-PCM | ✔ | su | `test_f3_freq.Solvent.test_pcm_matches_direct` |
| G-S03 | SMD | Çözücü modeli: SMD | ✔ | suyun suda çözünme enerjisi | `test_f3_freq.Solvent.test_smd_water_solvation`<br>`test_f3_freq.Solvent.test_smd_cds_reference_values`<br>`test_f3_freq.Solvent.test_smd_electrostatics_match_reference` |
| G-S04 | IPCM, SCIPCM, Onsager | Çözücü modeli: ddCOSMO | ≈ | su | `test_f3_freq.Solvent.test_solvent_hessian_numeric_matches_analytic_reference` |
| G-S05 | Dengesiz çözücü | Uyarılmış durumlar: dikey uyarılmada ε∞ | ✔ doğrusal yanıt | formaldehit, suda | `test_f8_td.SolventTests.test_pcm_nonequilibrium` |
| G-S06 | Durum özel çözücü | — | ✘ gerekli yanıt yok | — | — |
| G-S07 | Çözücü listesi | Çözücü araması (179 çözücü); yarı ampirikte ALPB/GBSA | ✔ | tablo karşılaştırması | `test_f3_freq.Solvent.test_js_solvent_table_matches_engine`<br>`test_f3_freq.Solvent.test_gbsa_and_binary_alpb` |
| G-S08 | Açık + örtük çözücü | Kurucu › Açık çözücü, ardından çözücü modeli | ✔ | su kabuğu | `birim/builder3d › açık çözücü` |

## 5. Arayüz

| Kod | Özellik | Uygulamadaki karşılığı | Durum | Örnek | Testler |
|---|---|---|---|---|---|
| G-V01 | Yapı kurucu | 3B › Düzenle, parça kütüphanesi | ✔ | metan → toluen | `ekran/builder › boş sahne metan`<br>`birim/builder3d › parça kütüphanesi` |
| G-V02 | Kendi parçam | Kurucu › Seçili hidrojenden parça olarak kaydet | ✔ | benzen + metil | `birim/builder3d › parça bağlama` |
| G-V03 | İç koordinat değiştirme | Kurucu › İç koordinat | ✔ | iki atom uzaklığı | `ekran/builder › iç koordinat`<br>`birim/builder3d › iç koordinatlar` |
| G-V04 | Simetrileştirme | Kurucu › Simetri | ✔ | toluen | `ekran/builder › simetri kartı`<br>`birim/symmetry › nokta grubu: ±0,01` |
| G-V05 | Z-matris, Kartezyen, bağlantı | Kurucu › Koordinat tablosu; biçim dönüştürücü | ✔ | etan → eten | `ekran/builder › bağ derecesi`<br>`birim/qm-io › Z-matris gidiş-dönüşü` |
| G-V06 | Kalıntı düzenleyici | Protein kartı; Kurucu › Kalıntı adı | ✔ | miyoglobin | `ekran/protein › dizi: 4 zincir` |
| G-V07 | Ayna görüntüsü | Kurucu › Ayna görüntüsü | ✔ | CHFClBr | `ekran/builder › öğe değiştirme`<br>`birim/builder3d › ayna görüntüsü` |
| G-V08 | Temizle, hidrojen ekle | Kurucu › Temizle, H ekle | ✔ | etan | `birim/builder3d › H sil ve geri ekle`<br>`birim/builder3d › fixHydrogens` |
| G-V09 | Atom grupları, katmanlar | Kurulum › Katmanlar | ✔ | etanol | `ekran/calc-layers › atomları yaz` |
| G-V10 | Hesap kurulum penceresi | Hesap › Kurulum | ✔ | kafein | `ekran/calc › Hesap görünümüne geçilir`<br>`ekran/calc › yük/çokluk uyumsuzluğu` |
| G-V11 | Şemalar, hızlı başlat | Şablonlar, kendi şablonum | ✔ | — | `birim/calc-setup › şablonlar: uygulama`<br>`birim/calc-results › cleanTemplates` |
| G-V12 | İş yöneticisi | İşler listesi; Çalışma Alanı › Hesaplar | ✔ | kafein | `birim/qm-jobs › sıra ve eşzamanlılık`<br>`ekran/calc › Çalışma Alanı` |
| G-V13 | Sonuç özeti | Sonuçlar › Özet | ✔ | kafein | `birim/calc-results › extractSummary` |
| G-V14 | Yük gösterimi; atom ve bağ özelliklerinin (spin, kayma, Fukui, kuvvet, bağ uzunluğu ve derecesi) 3B renk ve etiketi, dipol okunun ayarları | Yükler › Etiket ve Renk; Elektrik › Dipol momenti | ✔ | kafein | `ekran/calc-elec › Yükler ve bağlar`; `ekran/analysis › atom ve bağ` |
| G-V15 | Yüzeyler ve küpler | Yüzeyler, Orbitaller sekmeleri: α/β yoğunluğu, NMR perdeleme yoğunluğu, Laplasyen, ELF, indirgenmiş gradyan, her veriyi her yüzeye giydirme, tek lob, kesme, çözücü kovuğu, 3B kontur düzlemi | ✔ | kafein | `ekran/calc-elec › Yüzeyler`<br>`ekran/calc-elec › Orbitaller`<br>`ekran/analysis › yüzeyler: perdeleme yoğunluğu`<br>`birim/calc-surfaces › onSurface` |
| G-V16 | Küp aritmetiği | Yüzeyler › Küp aritmetiği | ✔ | — | `birim/cube › aritmetik` |
| G-V17 | Titreşim animasyonu, elle yer değiştirme, dipol türevi oku, film | Titreşimler › oynat, oklar, sürgü; GIF, WebM, MP4, PNG kareleri | ✔ | kafein | `ekran/calc-freq › Titreşimler`<br>`ekran/analysis › titreşim: elle yer değiştirme`<br>`birim/spectrum › GIF: 256 renge kadar` |
| G-V18 | Spektrumlar; birkaç hesabın ağırlıklı birleşik spektrumu | IR, Raman, VCD, ROA, UV-Vis, ECD, NMR, EPR, vibronik, fotoelektron; Spektrumları birleştir | ✔ | — | `birim/calc-vib › VCD: çizgiler`<br>`ekran/calc-td › dikey uyarılmalar`<br>`ekran/calc-nmr › NMR`<br>`birim/calc-specmix › ağırlıklı ortalama`<br>`ekran/analysis › çoklu spektrum` |
| G-V19 | Deneysel spektrumla karşılaştırma | Spektrum › Deneysel dosya (CSV, JCAMP-DX) | ✔ | — | `birim/spectrum › JCAMP`<br>`ekran/calc-freq › deneysel spektrum` |
| G-V20 | Konformer ortalaması | İş türü: Konformer araması; topluluk spektrumları | ✔ | bütan | `test_f10_conf.Search.test_butane`<br>`birim/calc-conformers › topluluk spektrumu`<br>`ekran/calc-conformers › sıcaklık ve ağırlık türü` |
| G-V21 | Tarama, IRC, iyileştirme ve dinamik grafikleri; yol boyunca uzaklık, açı, dihedral ve gradyan; 2B taramanın 3B enerji yüzeyi | Sonuç grafikleri ve oynatıcı; Isı haritası / 3B yüzey | ✔ | — | `ekran/calc-paths › 1B tarama`<br>`ekran/analysis › iyileştirme: gradyan grafiği`<br>`ekran/analysis › 2B tarama: 3B enerji yüzeyi`<br>`birim/surface-plot › dörtgenler arkadan öne`<br>`birim/calc-results › extractOpt: olaylardan` |
| G-V22 | Termokimya tablosu | Termokimya sekmesi | ✔ | — | `ekran/calc-freq › Termokimya` |
| G-V23 | NMR referansı | NMR › Referans (TMS, CFCl₃, H₃PO₄, NH₃, kendi değerim) | ✔ | — | `test_f9_mag.References.test_computed_then_cached`<br>`birim/calc-magnetic › kayma` |
| G-V24 | Kristal kurucu | Kristal kutusu: hazır yapılar, dosyadan hücre, süper hücre, ilkel hücre | ✔ | silisyum, POSCAR | `birim/crystal › ilkel ve geleneksel hücre`<br>`ekran/calc-pbc › hücre işlemleri` |
| G-V25 | Aktif uzay seçimi | Orbitaller sekmesi › Aktif uzaya al | ✔ | — | `ekran/calc-corr › aktif uzay` |
| G-V26 | Resim ve film dışa aktarma | 3B › Görüntü, video; Titreşimler › GIF, WebM | ✔ | — | `birim/export3d › `<br>`birim/spectrum › GIF: küçük palet` |
| G-V27 | Hidrojen bağı gösterimi | Yükler ve bağlar › Hidrojen bağları | ✔ | su ikilisi | `birim/calc-elec › hbonds`<br>`ekran/calc-elec › Su dimeri` |
| G-V28 | Nanotüp kurucu | Kristal kutusu › Nanotüp (n, m) | ✔ | (5,5) | `birim/crystal › nanotüp`<br>`ekran/calc-pbc › katman ve nanotüp` |
| G-V29 | Grafik özellikleri: yakınlaştırma, kaydırma, eksen ve eğri ayarları, veri kaydı | Her grafikte araç düğmeleri ve sağ tık menüsü | ✔ | — | `birim/plot › kullanıcının görünümü`<br>`ekran/analysis › grafik: dikdörtgenle yakınlaştırma` |
| G-V30 | Newman izdüşümü | Kurucu › Newman izdüşümü; Düzenle menüsü; dihedral ölçümü | ✔ | dopamin | `birim/newman › ön–arka açısı`<br>`ekran/view-tools › Newman` |
| G-V31 | Koordinat eksenleri, sis, önden kesme | Görünüm kartı › Koordinat eksenleri, Derinlik | ✔ | kafein | `ekran/view-tools › eksenler, sis ve önden kesme` |
| G-V32 | Dikdörtgenle atom seçimi; seçimi bağ, uzaklık, element ve kalıntıya göre genişletme | Araç şeridi; Düzenle › Atom seçimi | ✔ | aspirin, miyoglobin | `birim/builder3d › grow`<br>`ekran/view-tools › dikdörtgenle seçim`<br>`ekran/view-tools › protein: dikdörtgen seçim` |
| G-V33 | Birkaç yapının birlikte dönen görünümleri | Sahne › Yan yana; Konformerler › Yan yana göster | ✔ | aspirin, salisilik asit | `birim/multi-view › bölme düzeni`<br>`ekran/view-tools › yan yana`<br>`ekran/calc-conformers › konformerler yan yana` |
| G-V34 | Yayın için görüntü: TIFF, EPS, JPEG; istenen boyut, nokta/inç, gri tonlama | Dışa aktar › Görüntü; her grafiğin sağ tık menüsü › Başka biçim ya da boyutta kaydet | ✔ | kafein | `birim/image-io › TIFF: RGB, saydamlık ve gri`<br>`birim/image-io › vektör EPS`<br>`birim/plot › istenen genişlik ve çözünürlükten piksel`<br>`ekran/calc-table › grafik: TIFF, EPS ve SVG`<br>`ekran/calc-table › 3B sahne: TIFF gri ve saydam` |
| G-V35 | Hesap günlüğünde arama | Günlük › Günlükte ara; Ctrl+F | ✔ | — | `birim/text-find › büyük/küçük harf`<br>`ekran/calc-table › günlükte arama` |
| G-V36 | Hesapların sonuç tablosu: enerji, termokimya, dipol, sınır orbitalleri, sanal frekans; göreli enerji, sıralama, süzme | İşler › Sonuç tablosu; Çalışma alanı › Hesaplar; Sonuçlar menüsü | ✔ | kafein | `birim/calc-table › göreli enerjiler`<br>`birim/calc-table › CSV`<br>`ekran/calc-table › tablo: ayrıntılar okunur`<br>`ekran/calc-table › çalışma alanında seçilen` |
| G-V37 | Konformer enerjileri grafiği | Konformerler › Konformer enerjileri | ✔ | etanol | `birim/calc-conformers › enerji grafiği serileri`<br>`ekran/calc-conformers › GFN2 araması` |

## 6. Yardımcı araçlar

| Kod | Özellik | Uygulamadaki karşılığı | Durum | Örnek | Testler |
|---|---|---|---|---|---|
| G-U01 | Ara dosya okuma ve yazma | İçe aktar, Dışa aktar | ✔ | su 6-31G* | `birim/qm-io › ara dosya: dalga fonksiyonu`<br>`birim/qm-io › ara dosya yaz → oku: orbitaller`<br>`ekran/calc-io › ara dosya içe aktarılır` |
| G-U02 | Küp üretimi | Yüzeyler; içe aktarılan dosyada yerel üretim | ✔ | su | `test_f4_props.Cubes.test_integrals`<br>`birim/qm-io › değerlendirici: ızgara`<br>`birim/qm-jobs › küp üretimi` |
| G-U03 | Küp aritmetiği | Yüzeyler › Küp aritmetiği | ✔ | — | `birim/cube › aritmetik` |
| G-U04 | Biçim dönüştürme | Dönüştür penceresi (xyz, Z-matris, girdi, mol, sdf, pdb) | ✔ | — | `birim/qm-io › dönüştürücü: her biçim`<br>`ekran/calc-io › biçim dönüştürücü` |
| G-U05 | Termokimyayı yeniden çözme | Termokimya: sıcaklık, basınç, izotop, ölçek; Titreşimler › İzotopolog karşılaştırması | ✔ | D₂O | `birim/calc-vib › termokimya: izotop değişikliği`<br>`birim/calc-isotopes › D₂O`<br>`ekran/analysis › izotopologlar` |
| G-U06 | Girdi denetimi | Girdi dosyası içe aktarma (karşılığı olmayan anahtarlar bildirilir) | ✔ | örnek girdiler | `birim/qm-io › anahtar kelimeler: karşılığı olmayanlar`<br>`birim/calc-f15 › anahtar kelimeler: ileri iş türleri`<br>`birim/calc-f15 › girdi dosyası` |

## 7. Ek özellikler

| Kod | Özellik | Uygulamadaki karşılığı | Durum | Örnek | Testler |
|---|---|---|---|---|---|
| E-01 | Tepkime enerji profili (çok basamaklı, çok yollu; elle değer, engeller, hız belirleyen aralık, projeye kayıt) | Tepkime yolu › Enerji profili | ✔ | — | `birim/rxn-profile › engeller`<br>`birim/rxn-profile › hız belirleyen`<br>`ekran/calc-paths › enerji profili` |
| E-02 | Tepkime termokimyası | Tepkime hesaplayıcısı | ✔ | — | `birim/calc-vib › tepkime: denkleştirme`<br>`ekran/calc-freq › Tepkime hesaplayıcısı` |
| E-03 | Konformer araması | İş türü: Konformer araması | ✔ | siklohekzan | `test_f10_conf.Search.test_cyclohexane`<br>`ekran/calc-conformers › GFN2 araması` |
| E-04 | Hesap raporu | Rapor › Hesap raporu şablonu | ✔ | — | `birim/calc-report › rapor: her iş türünün`<br>`ekran/calc-report › kur → hesapla → rapor`<br>`ekran/calc-report › PDF` |
| E-05 | Tablodan toplu hesap | Tablo › Toplu hesap | ✔ | — | `birim/calc-batch › plan ve çalıştırma`<br>`ekran/calc-batch › hesap: sonuç sütunları` |
| E-06 | Yardımcıyla hesap kurma | Mol: hesap_rehberi, hesap_kur, hesap_durumu, hesap_sonucu, spektrum_goster | ✔ | — | `birim/calc-guide › serbest metinden iş türü`<br>`birim/calc-guide › amaca göre öneri`<br>`ekran/calc › Mol araçları`<br>`ekran/calc-td › Mol: spektrum_goster`<br>`ekran/calc-nmr › Mol: spektrum_goster` |
| E-07 | Protein cebinden katmanlı hesap | Kenetlenme › Hesaba al (katmanlı) | ✔ | — | `birim/calc-layers › protein cebi`<br>`ekran/dock › seçili poz` |
| E-08 | Hesap kılavuzu ve tanıtım turu | Yardım › Hesap kılavuzu; Hesap ekranı › Kılavuz | ✔ | — | `birim/calc-guide › amaca göre hesap`<br>`ekran/calc-guide › kılavuz: bölümler` |
| E-09 | Kristal dosyasından kristal hesabı | Bilgi kartı › Kristal hesabı | ✔ | — | `ekran/crystal › bilgi kartındaki "Kristal hesabı"` |
| E-10 | Yakınsama panosu (ölçüt ÷ eşik, hedefe uzaklık, tanı, kuruluma uygulanan öneri) ve SCF özeti | Sonuçlar › Adımlar | ✔ | — | `birim/converge › tanı`<br>`ekran/converge › düzgün yakınsayan`<br>`ekran/converge › duraksayan` |
| E-11 | Yakınsama çalışması (temel set, ızgara, k noktası; sınıra uzatma) | İşler › Yakınsama çalışması | ✔ | — | `birim/conv-study › temel set basamakları`<br>`birim/conv-study › Helgaker`<br>`ekran/study › temel set merdiveni` |
| E-12 | Dinamik çözümlemesi (dengeye geliş, blok hatası, otokorelasyon, RMSF, g(r), RMSD haritası) | Sonuçlar › Yol › Dinamik çözümlemesi | ✔ | — | `birim/traj › dengeye geliş`<br>`birim/traj › RMSF`<br>`birim/traj › g(r)`<br>`ekran/calc-paths › dinamik çözümlemesi` |
| E-13 | Grafiklerde çözümleme (eğri uydurma, tepe, türev, integral, düzleştirme, iki imleç) | Grafik menüsü › Çözümle | ✔ | — | `birim/fit › doğru ve polinom`<br>`birim/fit › Gauss ve Lorentz`<br>`birim/fit › tepe bulma`<br>`ekran/plot-tools › menüden açılır` |
| E-14 | Tablo grafikleri (dağılım ve regresyon, histogram, kutu grafiği, korelasyon haritası) ve sütun istatistikleri | Tablo › Grafikler | ✔ | — | `birim/table-charts › istatistikler`<br>`birim/table-charts › histogram`<br>`ekran/table-charts › dağılım` |
| E-15 | Öğrenmeli kuvvet alanı (eğitilmiş modelden enerji ve kuvvet; iyileştirme, frekans, tarama ve dinamikte kullanılabilir; model kullanıcınındır) | Yöntem › Öğrenmeli kuvvet alanı · Ayarlar › Hesap motorları › Model | ✔ | su, analitik–sayısal gradyan | `test_mlpot.Gradient.test_analytic_gradient_matches_finite_difference`<br>`test_mlpot.Jobs.test_single_point_and_optimization`<br>`test_mlpot.Jobs.test_frequencies_use_the_numeric_hessian`<br>`birim/calc-setup › öğrenmeli kuvvet alanı: düzey modeli taşır, model yoksa uyarır` |
| E-16 | Hirshfeld yüzeyi, parmak izi grafiği ve element çifti başına temas yüzdeleri | Kristal kartı › Moleküller arası temaslar › Hirshfeld yüzeyi | ✔ | üre (12 K nötron yapısı) | `birim/hirshfeld › Hirshfeld: üre kristalinde yüzey, parmak izi ve temaslar`<br>`birim/hirshfeld › Hirshfeld: özdeş atomlar arasında yüzey tam orta noktadadır ve ∫w dV hücre hacmini verir`<br>`birim/hirshfeld › atom yoğunluğu: ∫ρ dV her element için elektron sayısını verir`<br>`ekran/xrd › ağ yapıda Hirshfeld yüzeyi hesaplanmaz, nedeni söylenir`
| E-17 | Prokristal boşlukları (hacim, oran, yüzey) ve enerji çerçevesi (komşu çiftleri, etkileşim enerjisi, kafes enerjisi kestirimi) | Kristal kartı › Hirshfeld yüzeyi › Boşluklar, Enerji çerçevesi | ✔ | üre, kaya tuzu | `birim/hirshfeld › boşluk çözümlemesi: yoğun kristalde boşluk yok, moleküler kristalde var`<br>`birim/frameworks › komşu çiftleri ve çokluk: üre hücresinde temas eden bütün moleküller sayılır`<br>`birim/frameworks › etkileşim enerjisi ve kafes kestirimi: E(AB) − E(A) − E(B), silindir kalınlığı enerjiyle ölçekli`<br>`ekran/xrd › Hirshfeld yüzeyi: üre kristalinde alan, parmak izi, temas yüzdeleri, boşluklar ve çift tablosu`
| E-18 | Yoğunluk topolojisi (QTAIM): bağ, halka ve kafes kritik noktaları, her noktada ρ · ∇²ρ · eliptiklik · G, V, H; bağ yolları ve Poincaré–Hopf denetimi | Özellikler › Yoğunluk topolojisi (QTAIM) · Elektrik sekmesi | ✔ | su, benzen, su ikilisi (hidrojen bağı) | `test_qtaim.WaterTopology.test_counts_and_poincare_hopf`<br>`test_qtaim.WaterTopology.test_bond_critical_point_values`<br>`test_qtaim.BenzeneTopology.test_ring_critical_point_and_ellipticity`<br>`test_qtaim.HydrogenBond.test_closed_shell_signature`<br>`test_qtaim.Derivatives.test_gradient_and_hessian_match_finite_difference`<br>`ekran/calc-elec › Yoğunluk topolojisi: kritik nokta tablosu, sahnede küreler ve bağ yolları` |
| E-19 | SAR çözümlemesi: eşleşmiş moleküler çiftler (halka dışı tek bağ kesimi), R-grup dönüşüm özeti, aktivite uçurumları, iskelet gruplama ve PCA + k-ortalamalar kütüphane haritası (seçim tabloyu süzer) | Tablo › SAR | ✔ | aspirin/salisilik asit, parasetamol/fenasetin serisi | `birim/sar › aynı çekirdeği paylaşan moleküller eşleşir, değer farkı taşınır`<br>`birim/sar › Murcko iskeleti yan zinciri atar, halkasız molekülde boştur`<br>`birim/map › iki kümeli veride kümeler birinci bileşende ayrışır`<br>`birim/map › aynı tohumla aynı sonuç, iyi ayrılmış kümeleri bulur`<br>`ekran/sar › eşleşmiş çiftler: tek bağ değişimi ve değer farkı`<br>`ekran/sar › harita: hesaplanan sütunlarla çizilir, seçim tabloyu süzer` |
| E-20 | Betik konsolu: kullanıcı betikleri ayrı iş parçacığında (dosya, ağ ve uygulama belleği kapalı), donmuş komut listesi, zaman aşımı ve Durdur, kayıtlı betikler, işlem kaydından makro; eklentiler kullanıcı klasöründen okunur ve ilk çalıştırmada güven sorulur | Şerit › Betik konsolu · Pencere › Betik konsolu (Ctrl+Shift+B) | ✔ | — | `birim/script-api › ağ ve kod yükleme kapatılacaklar listesindedir`<br>`birim/script-api › her komut ya uygulama işlevine ya da yerel karşılayıcıya bağlı`<br>`birim/macro › yinelenebilir işlem betik satırı, ötekiler açıklama olur`<br>`birim/plugins › klasör dışına çıkan ya da betik olmayan giriş kabul edilmez`<br>`ekran/script › ağ, kod yükleme ve uygulama belleği betikten kapalıdır; api donmuştur`<br>`ekran/script › eklenti listelenir; ilk çalıştırmada güven sorulur ve onay sonrası koşar`<br>`ekran/script › bitmeyen betik durdurulur` |
| E-21 | Kinetik: geçiş durumu kuramıyla hız sabiti (standart durum gaz 1 atm ya da çözelti 1 M), Wigner ve asimetrik Eckart tünellemesi, değişimsel (CVT) en yüksek ΔG‡, k(T) eğrisi ile Arrhenius ve Eyring uydurması, mikrokanonik k(E) (Beyer–Swinehart doğrudan sayım) ve kütle etkisi yasasıyla kinetik model çözümü (katı sistemlerde örtük adım, akı ve duyarlılık, deneysel eğriye uydurma) | İşler › Kinetik… · Sonuçlar › Kinetik… | ✔ | tek ve iki moleküllü tepkime, A→B→C dizisi, tersinir denge | `birim/kinetics › tek moleküllü hız sabiti (kT/h)·e^{−ΔG‡/RT} ile birebir aynıdır`<br>`birim/kinetics › iki moleküllü tepkimede standart derişime bölünür; çözeltide c°=1 M`<br>`birim/kinetics › Eckart: küçük sanal frekansta κ→1, engel büyüdükçe parabolik limite yaklaşır`<br>`birim/kinetics › Arrhenius ve Eyring uydurmaları k(T) eğrisini geri verir`<br>`birim/kinetics › tek osilatörde doğrudan sayım tam sonucu verir`<br>`birim/kinetics › birinci mertebe çözüm analitik sonuca uyar ve kütle korunur`<br>`birim/kinetics › katı sistem (hızlı ve yavaş adım) kararlı çözülür`<br>`birim/kinetics › hız sabiti uydurma sentetik veriyi geri bulur`<br>`ekran/kinetics › hız sabiti: ΔG‡, κ ve k verilir, k(T) grafiği çizilir`<br>`ekran/kinetics › kinetik model: şema çözülür, derişim ve akı tablosu gelir`<br>`ekran/kinetics › deneysel eğriye uydurma hız sabitini bulur`<br>`ekran/kinetics › RRKM: engel kendiliğinden gelir, k(E) tablosu çizilir` |
| E-22 | Deney tasarımı: tam ve kesirli çarpanlı (üreteçleriyle), Plackett–Burman tarama, merkezi birleşik (döndürülebilir ya da yüz ortası), Box–Behnken, Latin hiperküp; sonuçların etki büyüklükleri (Pareto), varyans çözümlemesi (kareler toplamı, F, p), yanıt yüzeyi ve kutu içinde en iyi nokta; Gauss süreciyle Bayesçi deney önerisi (beklenen iyileşme ya da üst güven sınırı, toplu öneri, kategorik etken) | Tablo › Deney tasarımı… | ✔ | sıcaklık–süre–çözücü verim denemesi | `birim/doe › tam çarpanlı: bütün birleşimler, dik sütunlar, gerçek değerler`<br>`birim/doe › kesirli çarpanlı: 2^(4−1), üreteç sütunu çarpımdan gelir, sütunlar dik`<br>`birim/doe › Plackett–Burman: deney sayısı etkenden bir fazlasına yuvarlanır, sütunlar dengeli ve dik`<br>`birim/doe › merkezi birleşik: küp + eksen + merkez, döndürülebilir α = (2^k)^¼`<br>`birim/doe › Box–Behnken: köşe noktası yok, ikişer etken değişir`<br>`birim/doe › Latin hiperküp: her dilim bir kez, aynı tohumda aynı tasarım`<br>`birim/doe › regresyon bilinen katsayıları geri verir`<br>`birim/doe › F dağılımı kuyruğu çizelge değerlerini verir`<br>`birim/doe › ANOVA gerçek etkileri bulur, gürültüyü ayırır`<br>`birim/doe › yanıt yüzeyi ve en iyi nokta: ikinci derece modelin tepesi bulunur`<br>`birim/doe › Gauss süreci eğitim noktalarından geçer, aralarda belirsizlik verir`<br>`birim/doe › beklenen iyileşme bilinen değerleri verir`<br>`birim/doe › öneri döngüsü bilinen en iyiye yaklaşır`<br>`birim/doe › en küçültme, toplu öneri ve kategorik etken`<br>`ekran/doe › tasarım kurulur: tam, kesirli, tarama, yanıt yüzeyi ve örnekleme`<br>`ekran/doe › tasarım tabloya yazılır`<br>`ekran/doe › çözümleme: etkiler, varyans çözümlemesi ve en iyi nokta`<br>`ekran/doe › Bayesçi öneri: deneyler önerilir ve tabloya yazılır` |

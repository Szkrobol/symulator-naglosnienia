# Symulator nagłośnienia

**Status:** działa · **Właściciel:** Tymoteusz Szkrobol · **Repo:** https://github.com/Szkrobol/symulator-naglosnienia · **Demo:** https://szkrobol.github.io/symulator-naglosnienia/
**Brief z:** 11.12.2026 · **Orchestrator:** sesja Superagent, Issue #1 · **Zbudowane:** 11.12.2026

Symulator nagłośnienia: model źródeł, SPL, pokrycie, opóźnienia delay towers, headroom. Statyczna aplikacja z heatmapą na canvas.

---

## Cel

Policzyć przed koncertem, jak głośno i gdzie zagra zestaw: rozkład SPL na widowni, pokrycie, opóźnienia wież delay i zapas mocy. Zastąpić zgadywanie „na ucho" modelem fizycznym, który można pokazać zespołowi i organizatorowi.

## Dla kogo

1. Zelene Nebo i Tymoteusz jako realizator: szybka symulacja przed wyjazdem.
2. Małe firmy nagłośnieniowe i technicy: narzędzie do planowania, potencjalnie sprzedawane lub jako demo kompetencji.

## Zakres MVP

- Biblioteka źródeł: kolumna punktowa, line array (segmenty), subbas; parametry: SPL max @1 m, pasmo, moc, pokrycie poziome/pionowe.
- Geometria: scena, widownia (prostokąt lub trapez), źródła na planie (x, y, wysokość, kierunek, tilt), maks. 8 źródeł.
- Fizyka: spadek 20·log10(r), pochłanianie powietrza zależne od częstotliwości, suma koherentna i niekoherentna, wyrównanie poziomów.
- Heatmapa SPL na siatce (canvas), profil wzdłuż linii przez widownię, histogram pokrycia (ile % widowni w przedziale ±3 dB).
- Delay towers: dystans → opóźnienie w ms (d/343), wyrównanie fazy, wpływ na sumowanie.
- Headroom: wymagana moc wzmacniacza vs moc kolumn, ustawienie limittera.
- Zapis konfiguracji do JSON, eksport PNG z heatmapą i legendą, eksport CSV z siatki SPL.
- Presety: mały klub, scena plenerowa, sala z balkonem.

## Ekrany

1. Edytor planu (przeciąganie źródeł, siatka w metrach).
2. Heatmapa z legendą dB i przełącznikiem pasma (full / low / high).
3. Panel wyników: max SPL, równomierność, punkty krytyczne, opóźnienia.
4. Eksport i presety.

## Stos i ograniczenia


- **Frontend:** HTML + CSS + JavaScript (vanilla, bez frameworka i bez build-stepu). Jeśli okaże się, że framework daje realną korzyść, decyzja musi być uzasadniona w README.
- **Zależności:** tylko biblioteki ładowane lokalnie z `vendor/` (żadnych CDN w produkcji), wersje przypięte.
- **Dane:** pliki JSON w repo albo localStorage. Żadnych encji Base44, żadnych backend functions, żadnych workflowów Base44.
- **Hosting:** GitHub Pages z gałęzi `main`, katalog główny.
- **Sekrety:** `.env` lokalnie, GitHub Secrets w CI. Zero kluczy w repo i w historii commitów.
- **Wygląd:** wspólny motyw `assets/theme.css` (ciemny, responsywny, dostępny), własne SVG zamiast obrazków, bez zewnętrznych fontów.

- Wszystkie obliczenia w czystym JS w `src/physics.js`, oddzielone od UI, żeby dały się testować bez przeglądarki.

## Kryteria akceptacji

Sprawdzone 11.12.2026, nie założone.

- [x] Działa na GitHub Pages pod publicznym linkiem wpisanym w README — https://szkrobol.github.io/symulator-naglosnienia/ (HTTP 200, poprawny tytuł).
- [x] Działa na telefonie (360 px) i na desktopie, bez poziomego przewijania — zmierzone `scrollWidth == clientWidth` przy 360 px i 1280 px.
- [x] Zero requestów do Base44 i zero zależności od płatnych usług — brak jakichkolwiek requestów zewnętrznych, zero bibliotek.
- [x] README: co robi, jak uruchomić lokalnie, jak wdrożyć, link do demo, ograniczenia.
- [x] `LICENSE` (MIT), `.gitignore`, `BRIEF.md` zaktualizowany o decyzje podjęte w trakcie.
- [x] Testy logiki w `tests/` z runnerem bez zależności (`node tests/run.js`), wszystkie przechodzą — 39 testów, 0 błędów.
- [x] Lighthouse (mobile) min. 90 w każdej kategorii poza PWA — performance 94–95, accessibility 100, best practices 100, SEO 100 (Lighthouse 12, profil mobilny, serwer lokalny bez kompresji i cache).
- [x] Commit po polsku: `projekt: co zmieniono`, jedna zmiana = jeden commit.
- [x] Issue z etykietą `orchestrator` zamknięte z linkiem do demo i listą tego, co zostało poza zakresem.
- [x] Testy fizyki: podwojenie odległości daje −6,02 dB; dwa źródła koherentne +6 dB; dwa niekoherentne +3 dB; opóźnienie 10 m = 29,2 ms.
- [x] Heatmapa 200×200 px liczy się poniżej 100 ms na przeciętnym laptopie — zmierzone 60 ms w Node, 55–62 ms w przeglądarce.
- [x] Wynik opisany słownie: „w pierwszym rzędzie 102 dB, w ostatnim 91 dB, różnica 11 dB, zalecany delay” — generowany z danych, nie z szablonu.

## Poza zakresem

Pomiar mikrofonem, import plików producentów (GLL/CLF), modelowanie odbić od ścian, sterowanie mikserem.

## Ryzyka

Model nie uwzględnia pomieszczenia. Rozwiązanie: wyraźne zastrzeżenie „symulacja w wolnej przestrzeni, bez odbić" i pole na korektę empiryczną.

---

## Decyzje podjęte w trakcie budowy

Rzeczy, których brief nie rozstrzygał, a trzeba było wybrać.

1. **Skrypty jako UMD, nie ES modules.** `src/physics.js` i `src/presets.js` rejestrują się i w `window`, i w `module.exports`. Dzięki temu `node tests/run.js` ładuje dokładnie ten sam plik, który widzi przeglądarka — bez bundlera, bez `package.json`, bez duplikatu kodu w testach. Aplikacja działa też po otwarciu `index.html` z dysku, bo nie ma `fetch` ani modułów.
2. **Presety w `src/presets.js`, nie w `data/*.json`.** `fetch` na `file://` nie działa, a JSON w repo i tak nie byłby edytowalny bez serwera. Struktura katalogów z README zmieniona świadomie.
3. **Kąt pokrycia definiowany w punktach −6 dB.** Na krawędzi wiązki tłumienie wynosi 6 dB, dalej rośnie kwadratowo do limitu 40 dB. To konwencja producentów, więc liczby z briefu producenta wpisuje się bez przeliczania.
4. **Sumowanie częściowo koherentne.** Zamiast przełącznika „koherentne albo nie" liczona jest pełna formuła `P = ΣPᵢ + Σ2√(PᵢPⱼ)·γ·cos(φᵢ−φⱼ)`, gdzie γ maleje z częstotliwością (`1/(1+(f/250)²)`). Czysto koherentna suma na 4 kHz daje grzebień, którego w paśmie oktawowym nie słychać. Użytkownik może wymusić 0 albo 1.
5. **Minimalna odległość 1 m.** Specyfikacja „SPL @1 m" nie opisuje bliższych punktów, a bez tego ograniczenia pierwszy rząd dostawał +6 dB z niczego.
6. **Suwak wzmocnienia systemu.** Brief mówi o „wyrównaniu poziomów", ale bez wspólnego gainu heatmapa pokazywała 125 dB w klubie i wyglądała na zepsutą. `gainDb` (domyślnie −12 dB) przesuwa wszystkie źródła; 0 dB = pełne wysterowanie. Wartości na heatmapie to możliwości zestawu, nie ustawienie na koncercie.
7. **Rzędy liczone medianą, nie średnią.** Skraje szerokiej widowni wypadają poza wiązkę i średnia zaniżałaby cały rząd przez geometrię, a nie przez poziom.
8. **Reguła delay: głębokość ≥ 20 m i tył cichszy o > 6 dB.** Wcześniejsza wersja proponowała wieżę na 3 m od sceny w 16-metrowej sali, co nie ma sensu. Pozycja wieży to miejsce na osi, gdzie poziom spada 6 dB poniżej pierwszego rzędu, z dolnym ograniczeniem 30 % głębokości.
9. **Skala kolorów z widowni, nie z całego planu.** Scena i kulisy mają bardzo niski poziom i spłaszczały kontrast tam, gdzie coś znaczy.
10. **Siatka liczona porcjami po ~5 ms.** Pierwsza wersja liczyła całą siatkę w jednym bloku i blokowała wątek na tyle, że Lighthouse dawał 60 punktów za wydajność. Teraz siatka idzie w kawałkach przez `requestAnimationFrame`, a statystyki widowni liczą się z gotowej siatki, nie z drugiego przebiegu. Wynik: 94–95.
11. **Kolory akcentów przyciemnione w trybie jasnym.** Wspólny motyw ma jasny wariant tła, ale zieleń `#7ee787` i żółty `#f0b429` na białym tle mają kontrast 1,5:1. Nadpisane w `app.css` tylko dla `prefers-color-scheme: light`, żeby nie ruszać wspólnego pliku.
12. **CSV ze średnikiem i kropką dziesiętną.** Średnik, bo polski Excel; kropka, bo parsery są przewidywalniejsze. Opisane w README.

## Rozszerzenie 11.12.2026 — obiekt, kształt i muzyka

Po zamknięciu Issue #1 właściciel poprosił o wybór miejsca koncertu, wymiarów i kształtu sali, pleneru oraz rodzaju muzyki. Dopisane do MVP:

- **Typ obiektu** (plener, klub, sala, hala, kościół, amfiteatr, studio) z domyślną wysokością i pogłosem.
- **Pogłos RT60** włączający pole pogłosowe liczone modelem Sabine'a.
- **Kształt widowni**: prostokąt/trapez (już był) i amfiteatr w łuku.
- **Rodzaj muzyki** (8 gatunków): docelowy SPL i przechył widma.
- **Docelowy SPL** wystawiony w interfejsie (wcześniej tylko w stanie).
- Piąty preset: amfiteatr 26 m w łuku.

### Decyzje przy rozszerzeniu

13. **Pogłos liczony Sabine'em, nie „współczynnikiem pogłosu".** A = 0,161·V/RT60, R = S·A/(S−A), L_rev = Lw + 10log₁₀(4/R) z Lw = SPL@1 m + 11. Dzięki temu użytkownik wpisuje RT60, czyli liczbę, którą realnie zna z pomiaru albo z projektu sali, a nie współczynnik pochłaniania.
14. **Pole pogłosowe liczone raz na konfigurację, nie na komórkę siatki.** Zależy tylko od zestawu i sali, więc siedzi w `prepare()` jako jedna liczba dodawana na końcu. Koszt: jedno dodawanie na punkt zamiast pętli po źródłach.
15. **Pokrycie raportowane podwójnie.** W sali pole pogłosowe wyrównuje poziom do ±1 dB i pojedyncza liczba „100 %" sugerowałaby, że zestaw jest idealnie ustawiony. Dlatego wynik podaje też pokrycie samego dźwięku bezpośredniego, odzyskane z różnicy mocy (10·log₁₀(10^(L/10) − P_rev)). Klub: 100 % całości, 58 % bez pogłosu — i to jest prawda o tym zestawie.
16. **Domyślne pogłosy obniżone względem pierwszego podejścia.** Amfiteatr 1,1 s dawał 0 dB różnicy przód–tył, co dla półotwartego obiektu jest nierealne; Sabine zakłada salę zamkniętą. Przyjęte 0,5 s.
17. **Przechył gatunku normalizowany do sumy mocy 1.** Bez tego zmiana gatunku zmieniałaby szerokopasmowy SPL i psuła sens „SPL max @1 m". Efekt uboczny jest fizyczny i zostawiony: w miejscu, gdzie góra nie dochodzi, przeniesienie energii do góry obniża odbierany poziom.
18. **Amfiteatr jako wycinek pierścienia.** Rzędy to łuki wokół punktu za sceną, promień z głębokości (min. 25 m), kąt rozwarcia z szerokości najdalszego rzędu. Przy łuku pole „szerokość przodu" jest wyłączone, bo wynika z geometrii.
19. **Test „suma oktaw = pełne pasmo"** zamiast sprawdzania, że gatunek nie zmienia poziomu — bo zmienia, i to poprawnie. Niezmiennikiem jest bilans mocy, nie stałość SPL.

### Stan po rozszerzeniu

- Testy: **50 / 50** (`node tests/run.js`).
- Lighthouse mobile (serwer lokalny): performance 95, accessibility 100, best-practices 100, SEO 100.
- Kształt łuku sprawdzony pikselowo: 9/9 próbek na zewnętrznym łuku trafia w obrys.
- Brak poziomego przewijania przy 360 px, zero błędów JS, zero requestów zewnętrznych.

## Znane ograniczenia

- Brak odbić: w pomieszczeniu realny poziom bywa inny o kilka dB.
- Widmo źródła to typowy kształt oktawowy, nie pomiar konkretnej skrzyni.
- Pokrycie jedno na całe pasmo — brak kierunkowości zależnej od częstotliwości.
- Balkon w presecie „sala z balkonem" jest przybliżony płaskim planem z pierścieniem delay.
- Brak modelu sprzężeń, monitorów i akustyki sceny.
- RT60 jest jeden dla całego pasma, a pole pogłosowe zakładane jako idealnie dyfuzyjne — w sali poziom wychodzi przez to równy, bez lokalnych odchyłek od ścian i wnęk.

---

## Definicja ukończenia

Projekt uznajemy za skończony, gdy wszystkie punkty z „Kryteria akceptacji" są spełnione i sprawdzone, demo działa pod publicznym linkiem, a Issue #1 jest zamknięte z podsumowaniem.

**Stan:** spełnione 11.12.2026.

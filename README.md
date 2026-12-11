# Symulator nagłośnienia

Rozkład SPL na widowni, pokrycie ±3 dB, opóźnienia wież delay i zapas mocy zestawu. Wszystko liczy się w przeglądarce, bez instalacji, bez konta i bez backendu.

**Demo:** https://szkrobol.github.io/symulator-naglosnienia/ · **Licencja:** MIT · **Status:** działa

## Co to robi

Ustawiasz obiekt (klub, sala, hala, kościół, amfiteatr, plener), kształt widowni (prostokąt, trapez, łuk) i rodzaj muzyki, wrzucasz źródła (kolumny punktowe, line array, subbasy, front fille, wieże delay) i dostajesz:

- **Heatmapę SPL** na planie, w wybranym paśmie: pełne, niskie, średnie, wysokie albo pojedyncza oktawa (63 Hz – 8 kHz).
- **Pokrycie ±3 dB** — ile procent widowni mieści się w przedziale wokół mediany, plus wersję ±6 dB.
- **Profil wzdłuż widowni** i **histogram rozkładu** poziomu.
- **Opis słowny wyniku**: „w pierwszym rzędzie 113 dB, w ostatnim 102 dB, różnica 11 dB, zalecany delay na 12 m (34 ms)”.
- **Tabelę opóźnień** — auto (d/343 od najbliższego źródła głównego) albo ręcznie, plus wpływ na sumowanie fazy.
- **Headroom** na źródło: ile musi wyprodukować na 1 m, ile może, margines mocy wzmacniacza i sufit limittera.
- **Zapis i eksport**: JSON z konfiguracją, PNG z heatmapą i legendą, CSV z siatką SPL.

Trzy presety: mały klub 12 × 10 m, scena plenerowa 24 × 30 m z wieżą delay, sala z balkonem 18 × 16 m.

## Jak to liczy

Model jest w jednym pliku, `src/physics.js`, bez DOM-u i bez zależności — dzięki temu te same funkcje działają w przeglądarce i w Node.

| Zjawisko | Model |
| --- | --- |
| Spadek z odległością | 20·log₁₀(r), źródło punktowe, minimum 1 m |
| Pochłanianie powietrza | oktawowo, ISO 9613-1, 20 °C / 50 % RH, 0,12 dB/km (63 Hz) – 76,6 dB/km (8 kHz) |
| Kierunkowość | kąt pokrycia = punkty −6 dB, dalej tłumienie rośnie kwadratowo do 40 dB |
| Sumowanie | suma mocy plus składnik koherentny: `P = ΣPᵢ + Σ 2·√(PᵢPⱼ)·γ·cos(φᵢ−φⱼ)` |
| Koherencja γ | 1 na dole pasma, 0 na górze (`1/(1+(f/250)²)`), wymuszalna w obie strony |
| Opóźnienie | d / 343 m/s, faza z drogi i z opóźnienia źródła |
| Pogłos | Sabine: A = 0,161·V/RT60, R = S·A/(S−A), L_rev = Lw + 10·log₁₀(4/R), Lw = SPL@1 m + 11 |
| Promień krytyczny | r_c = 0,141·√R — bliżej dominuje dźwięk bezpośredni |
| Gatunek | przechył widma oktawowego w dB, normalizowany do sumy mocy 1 |

## Uruchomienie lokalne

```bash
git clone https://github.com/Szkrobol/symulator-naglosnienia.git
cd symulator-naglosnienia
python3 -m http.server 8000
# otwórz http://localhost:8000
```

Aplikacja jest w pełni statyczna — nie ma build-stepu, `npm install` ani frameworka. Jeśli otworzysz `index.html` prosto z dysku, też zadziała: skrypty są zwykłymi `<script defer>`, a dane siedzą w `src/presets.js`, nie w `fetch`.

## Testy

```bash
node tests/run.js
```

Runner nie ma żadnych zależności. Sprawdza między innymi:

- podwojenie odległości daje −6,02 dB, ćwiartka +12,04 dB,
- dwa źródła koherentne sumują się +6 dB, niekoherentne +3 dB,
- 10 m to 29,2 ms opóźnienia,
- tłumienie powietrza rośnie z odległością i częstotliwością,
- krawędź wiązki to −6 dB, poza nią tłumienie rośnie kwadratowo,
- suma mocy pasm po normalizacji widma = 0 dB,
- siatka 200 × 200 liczy się poniżej 100 ms (na maszynie autora ok. 60 ms),
- każdy preset przechodzi analizę, CSV i JSON robią round-trip,
- limit 8 źródeł i odporność na śmieci w danych wejściowych,
- pogłos: RT60 = 0 wyłącza pole, dłuższy pogłos daje mniejszą stałą pomieszczenia, sala podnosi tył widowni,
- kształt łuku: wnętrze i zewnętrze sektora, kąt rozwarcia,
- suma mocy pasm równa się poziomowi pełnopasmowemu,
- przechył gatunku: elektronika ma wyraźnie więcej dołu niż klasyczna.

## Wdrożenie

GitHub Pages z gałęzi `main`, katalog główny. Push do `main` publikuje zmiany w ciągu minuty.

Alternatywy bez zmian w kodzie: Netlify, Cloudflare Pages albo Vercel — wystarczy wskazać katalog główny repozytorium, bez komendy build.

## Struktura

```
.
├── index.html        # punkt wejścia aplikacji
├── assets/
│   ├── theme.css     # wspólny motyw projektów
│   └── app.css       # warstwa aplikacji
├── src/
│   ├── physics.js    # cały model fizyczny, bez DOM-u
│   ├── presets.js    # biblioteka źródeł i presety pomieszczeń
│   └── app.js        # interfejs: plan, heatmapa, wykresy, eksport
├── tests/run.js      # testy logiki, node tests/run.js
├── BRIEF.md          # zakres, decyzje, kryteria akceptacji
└── README.md
```

Katalog `vendor/` nie istnieje, bo nie ma czego vendorować: zero bibliotek zewnętrznych, zero CDN, zero fontów z sieci.

## Ograniczenia

To symulacja w **wolnej przestrzeni**. Świadomie nie robi:

- **odbić** od ścian, sufitu i podłoża — w pomieszczeniu realny poziom bywa inny o kilka dB, zwykle w stronę ogona pogłosowego,
- **importu plików producentów** (GLL/CLF) — widmo źródła to typowy kształt oktawowy, nie pomiar konkretnej skrzyni,
- **kierunkowości zależnej od częstotliwości** w obrębie jednego źródła — pokrycie jest jedno na całe pasmo,
- **sprzężeń i sprzętu** — brak modelu mikrofonów, monitorów i akustyki sceny,
- **balkonów jako geometrii 3D** — preset „sala z balkonem” to przybliżenie płaskim planem z pierścieniem delay,
- **pogłosu zależnego od częstotliwości** — RT60 jest jeden dla całego pasma, choć w rzeczywistości dół i góra wybrzmiewają różnie,
- **nierównomierności pola pogłosowego** — model zakłada pole dyfuzyjne, więc w sali poziom wychodzi równy; realnie ściany, wnęki i publiczność robią lokalne odchyłki.

Poziomy na heatmapie to **możliwości zestawu** przy pełnym wysterowaniu, pomniejszone o suwak „wzmocnienie systemu” (domyślnie −12 dB). To nie jest ustawienie gainu na konkretnym koncercie.

Model nie zna też fazy w paśmie szerszym niż oktawa, więc koherentne sumowanie na górze pasma jest celowo wygaszane — inaczej dostajesz grzebień, którego w rzeczywistości nie słyszysz.

## Zasady projektu

1. **Zero zależności od Base44.** Żadnych encji, backend functions, workflowów ani hostingu Base44.
2. **Zero sekretów w repo.** `.env` lokalnie, GitHub Secrets w CI.
3. **Bez frameworka i bez build-stepu.** Statyczny HTML/CSS/JS.
4. **Dane w repo albo localStorage.** Nic, co ginie po wygaśnięciu subskrypcji.
5. **Test przed commitem.** `node tests/run.js` musi przechodzić.
6. **Commit po polsku:** `projekt: co zmieniono`.

## Licencja

MIT — szczegóły w [LICENSE](LICENSE).

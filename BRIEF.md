# Symulator nagłośnienia

**Status:** w budowie · **Właściciel:** Tymoteusz Szkrobol · **Repo:** https://github.com/Szkrobol/symulator-naglosnienia · **Demo:** https://szkrobol.github.io/symulator-naglosnienia/
**Brief z:** 11.12.2026 · **Orchestrator:** sesja Superagent, Issue #1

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


- [ ] Działa na GitHub Pages pod publicznym linkiem wpisanym w README.
- [ ] Działa na telefonie (360 px) i na desktopie, bez poziomego przewijania.
- [ ] Zero requestów do Base44 i zero zależności od płatnych usług.
- [ ] README: co robi, jak uruchomić lokalnie, jak wdrożyć, link do demo, ograniczenia.
- [ ] `LICENSE` (MIT), `.gitignore`, `BRIEF.md` zaktualizowany o decyzje podjęte w trakcie.
- [ ] Testy logiki w `tests/` z runnerem bez zależności (`node tests/run.js` albo `python tests/run.py`), wszystkie przechodzą.
- [ ] Lighthouse (mobile) min. 90 w każdej kategorii poza PWA, jeśli PWA nie dotyczy.
- [ ] Commit po polsku: `projekt: co zmieniono`, jedna zmiana = jeden commit.
- [ ] Issue z etykietą `orchestrator` zamknięte z linkiem do demo i listą tego, co zostało poza zakresem.

- [ ] Testy fizyki: podwojenie odległości daje −6,02 dB; dwa źródła koherentne +6 dB; dwa niekoherentne +3 dB; opóźnienie 10 m = 29,2 ms.
- [ ] Heatmapa 200×200 px liczy się poniżej 100 ms na przeciętnym laptopie.
- [ ] Wynik opisany słownie: „w pierwszym rzędzie 102 dB, w ostatnim 91 dB, różnica 11 dB, zalecany delay".

## Poza zakresem

Pomiar mikrofonem, import plików producentów (GLL/CLF), modelowanie odbić od ścian, sterowanie mikserem.

## Ryzyka

Model nie uwzględnia pomieszczenia. Rozwiązanie: wyraźne zastrzeżenie „symulacja w wolnej przestrzeni, bez odbić" i pole na korektę empiryczną.

---

## Definicja ukończenia

Projekt uznajemy za skończony, gdy wszystkie punkty z „Kryteria akceptacji" są spełnione i sprawdzone, demo działa pod publicznym linkiem, a Issue #1 jest zamknięte z podsumowaniem.

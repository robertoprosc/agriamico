---
name: "Solco"
description: "Managed Marketplace B2B per il contoterzismo agromeccanico in Puglia: calcare caldo, verde ulivo profondo e terracotta."
---

## Overview

**Solco** unisce la concretezza della terra pugliese alla precisione di un'infrastruttura agromeccanica digitale. Il sistema visivo è progettato per due pubblici complementari: proprietari terrieri (spesso urbani o non professionisti) che cercano trasparenza e semplicità su mappa, e contoterzisti strutturati che gestiscono flotte, rotte e fatturazione elettronica direttamente dal campo.

Lo stile combina **Modern Editorial** e **Soft Organic**: superfici chiare in pietra calcarea calda, tipografia autorevole ma leggibile sotto il sole, angoli morbidi e gerarchia spaziale ariosa per ridurre l'attrito operativo.

## Colors

La palette si ispira al paesaggio agricolo della Terra di Bari: pietra calcarea (`surface` `#FAF9F4`), verde ulivo profondo (`primary` `#163816` e `primary-container` `#2D4F2B`) e terracotta (`secondary` `#A23E18`) per gli stati attivi, gli avvisi di cluster e le azioni ad alta priorità.

```yaml
colors:
  accent: "#C85A32"
  success: "#2D6A3E"
  warning: "#B45309"
  light:
    primary: "#163816"
    on-primary: "#FFFFFF"
    primary-container: "#2D4F2B"
    on-primary-container: "#D3FCCA"
    secondary: "#A23E18"
    on-secondary: "#FFFFFF"
    secondary-container: "#FFDBCF"
    on-secondary-container: "#5C1900"
    tertiary: "#4F2233"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#FFD9E3"
    on-tertiary-container: "#350D1E"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    background: "#FAF9F4"
    on-background: "#1B1C19"
    surface: "#FAF9F4"
    surface-dim: "#DBDAD5"
    surface-bright: "#FAF9F4"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F5F4EF"
    surface-container: "#EFEEE9"
    surface-container-high: "#E9E8E3"
    surface-container-highest: "#E3E3DE"
    on-surface: "#1B1C19"
    surface-variant: "#DEE4D9"
    on-surface-variant: "#424840"
    outline: "#73796F"
    outline-variant: "#C2C8BD"
    inverse-surface: "#30312E"
    inverse-on-surface: "#F2F1EC"
    inverse-primary: "#A9D1A2"
  dark:
    primary: "#A9D1A2"
    on-primary: "#163716"
    primary-container: "#2D4F2B"
    on-primary-container: "#D3FCCA"
    secondary: "#FFB59C"
    on-secondary: "#5C1900"
    secondary-container: "#852A03"
    on-secondary-container: "#FFDBCF"
    tertiary: "#F7B4C9"
    on-tertiary: "#4E2233"
    tertiary-container: "#69384A"
    on-tertiary-container: "#FFD9E3"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    background: "#121411"
    on-background: "#E3E3DE"
    surface: "#121411"
    surface-dim: "#121411"
    surface-bright: "#383A36"
    surface-container-lowest: "#0D0F0C"
    surface-container-low: "#1B1C19"
    surface-container: "#1F201D"
    surface-container-high: "#292A27"
    surface-container-highest: "#343532"
    on-surface: "#E3E3DE"
    surface-variant: "#424840"
    on-surface-variant: "#C2C8BD"
    outline: "#8C9388"
    outline-variant: "#424840"
    inverse-surface: "#E3E3DE"
    inverse-on-surface: "#30312E"
    inverse-primary: "#446740"
```

## Typography

**Fraunces** conferisce autorevolezza editoriale ai titoli principali, alle slide del Pitch Deck e alle intestazioni di cantiere. **Overpass** garantisce massima leggibilità su mappa, form tecnici e schermi mobile in esterno. **Reddit Mono** è riservato a particelle catastali (`Fg. 14 / P.lla 302`), ettari, tariffe al metro/ettaro e formule di preventivazione, sempre con `tabular-nums`.

```yaml
typography:
  display-lg:
    fontFamily: "Fraunces"
    fontSize: 48px
    fontWeight: 700
    lineHeight: 54px
    letterSpacing: -0.75px
  display-lg-mobile:
    fontFamily: "Fraunces"
    fontSize: 32px
    fontWeight: 700
    lineHeight: 38px
    letterSpacing: -0.5px
  headline-lg:
    fontFamily: "Fraunces"
    fontSize: 34px
    fontWeight: 600
    lineHeight: 40px
    letterSpacing: -0.4px
  headline-lg-mobile:
    fontFamily: "Fraunces"
    fontSize: 26px
    fontWeight: 600
    lineHeight: 32px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Fraunces"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 30px
    letterSpacing: -0.2px
  title-lg:
    fontFamily: "Overpass"
    fontSize: 20px
    fontWeight: 700
    lineHeight: 28px
    letterSpacing: 0px
  title-md:
    fontFamily: "Overpass"
    fontSize: 16px
    fontWeight: 700
    lineHeight: 24px
    letterSpacing: 0.1px
  body-lg:
    fontFamily: "Overpass"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Overpass"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0.1px
  label-lg:
    fontFamily: "Overpass"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-sm:
    fontFamily: "Overpass"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.25px
  mono-md:
    fontFamily: "Reddit Mono"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0px
  mono-sm:
    fontFamily: "Reddit Mono"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0px
```

## Layout & Spacing

Su desktop la web-app utilizza una griglia fluida divisa tra area cartografica satellitare (60%) e pannello operativo/preventivo (40%) con passo rigoroso multiplo di 8px. Su mobile l'app operatore adotta una colonna singola con padding laterale di 16px e schede impilate con spaziatura uniforme.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 48px
  page-margin: 24px
```

## Elevation & Depth

Gerarchia affidata a **livelli tonali** (`surface` → `surface-container-low` → `surface-container-lowest`) e ombre ambientali morbide (`0 8px 24px -4px rgba(22, 56, 22, 0.08)`) per i pannelli flottanti su mappa. Evitare bordi spessi o ombre pesanti; usare `outline-variant` (`1px`) solo per separare dati tabellari o campi di input.

## Shapes

Linguaggio **Soft Organic**: schede principali con raggio ampio (`16px`), pannelli mappa e modali (`24px`), badge e pulsanti primari a pillola (`9999px`) per un'interazione tattile immediata anche su smartphone in campo.

```yaml
rounded:
  sm: 8px
  DEFAULT: 12px
  md: 16px
  lg: 24px
  full: 9999px
```

## Motion & Micro-interaction

Transizioni rapide e sobrie: il feedback su pulsanti e selettori avviene in `120ms`, mentre l'apertura di schede preventivo o fogli operatore usa una curva decelerata da `240ms`. Rispettare `prefers-reduced-motion` e animare solo `transform`, `opacity` e `color`.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 240ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 160ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tono di voce**: Diretto, concreto, rassicurante e tecnicamente preciso. Niente gergo da startup vuoto; parlare di ettari, particelle catastali, muretti a secco, SDI e Quaderno di Campagna.
- **Maiuscole**: Sentence case per titoli, etichette e pulsanti (`Prenota con Escrow`, `Avvia rilevamento GPS`).
- **Terminologia fissa**: Usare *particella catastale*, *contoterzista*, *intervento*, *sconto Cluster*, *pre-autorizzazione Escrow*, *fattura elettronica SDI*.
- **Numeri e unità**: Superfici in `ha` con due decimali (`2,40 ha`), importi in `€` con separatore decimale italiano (`€ 350,00`), distanze in `km` o `m`.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Chip** → `@components/chip.html` — `chip-action`, `chip-input`, `chip-with-icon`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`

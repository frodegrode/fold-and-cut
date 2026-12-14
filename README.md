# Vik och klipp

En 3D-visualisering av **fold-and-cut**: vik ett kvadratiskt papper med raka veck, klipp en enda rak linje genom alla lager och veckla ut. Ut kommer en stjärna, en gran eller ett hjärta.

Julversionen innehåller sju julformer som alla viks med *enkla vikningar* (hela bunten viks längs en linje), så att de även går att göra med riktigt papper. Varje form har ett utskrivbart Gör själv-blad med steg och mall.

## Kom igång

```sh
npm install
npm run dev      # utvecklingsserver
npm test         # geometritester
npm run build    # statisk sajt i dist/
```

`dist/` är en självstående statisk mapp med relativa sökvägar.

## Struktur

- `src/geom/` ren 2D-geometri: vikningssimulering (`fold.ts`), lösare för enkla vikningar (`solver.ts`) och framåtdesign (`design.ts`).
- `src/scene/` Three.js: papper med böjda veck och lagertjocklek, sax, teman och stämning.
- `src/shapes/data.json` vikningar och klipp för julformerna, genererade och verifierade av `npm run build:shapes`.
- `src/shapes/schematic.json` de svårare formerna (God Jul, pepparkaksgubbe m.fl.) med det allmänna veckmönstret: rakt skelett (straight skeleton) inne i och utanför figuren plus vinkelräta veck. Hopvikningen visas schematiskt, där varje skelettyta flyttas stelt så att sin kant hamnar på klipplinjen. Skelettet räknas av `straight-skeleton` (CGAL i WebAssembly) i headless Chrome vid bygget, `scripts/build-schematic.ts`; former i `scripts/complex-shapes.ts`.
- `scripts/` verktyg för att hitta vikningar (`search.ts`, `snow.ts`) och bygga formerna.

## Licens

GPL-3.0-or-later. Se `LICENSE`.

# ¿Quién puede pagar una casa?

Vivienda en España, 2015–2025: cuánto ha subido, por qué y quién lo está pagando.
Proyecto final de Visualización de datos (M2.859, UOC).

Web: https://practica2-viz-alberto-almuina.netlify.app
Código: https://github.com/AlbertoAlmuinha/quien-puede-pagar-una-casa

## Estructura

```
R/00_comun.R            paleta, tema de ggplot y funciones comunes
R/01_descarga.R         descarga de las fuentes
R/02_panel_municipal.R  panel municipio x año y resumen 2015-2024
R/03_coyuntura.R        series nacionales y europeas
R/04_ecv2025.R          microdatos de la Encuesta de Condiciones de Vida 2025
R/05_figuras.R          versión estática de algunos gráficos (ggplot2)
R/06_exportar_web.R     ficheros de datos de la web
docs/                   la web (HTML, CSS y D3, sin compilación)
```

## Cómo ejecutarlo

Los scripts se lanzan desde la raíz, en orden:

```
Rscript R/01_descarga.R
Rscript R/02_panel_municipal.R
...
Rscript R/06_exportar_web.R
```

Paquetes de R: dplyr, tidyr, readr, stringr, readxl, ggplot2, ggtext, sf, mapSpain, giscoR,
rmapshaper, eurostat y jsonlite. Hacen falta `curl` y `bsdtar` (vienen con macOS).

Los datos descargados (`data/`) no están en el repositorio por tamaño. Los que usa la web sí
(`docs/data`), así que para verla basta con:

```
cd docs
python3 -m http.server
```

y abrir http://localhost:8000.

## Fuentes

- Ministerio de Vivienda: SERPAVI 2011-2024, valor tasado, viviendas terminadas y compraventas.
- INE: Atlas de Distribución de Renta de los Hogares, Padrón, viviendas turísticas, IPV, IPC,
  Encuesta Trimestral de Coste Laboral, Estadística Continua de Población y ECV 2025.
- Eurostat (EU-SILC), OCDE (Affordable Housing Database) e IGN/GISCO a través de mapSpain.

## Licencia

Código bajo licencia MIT. Los datos son de sus organismos de origen.

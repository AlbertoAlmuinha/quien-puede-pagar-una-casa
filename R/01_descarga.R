# Descarga de las fuentes (se ejecuta desde la raiz: Rscript R/01_descarga.R)
#  1 SERPAVI, 2 ADRH, 3 Padron, 4 viviendas turisticas, 5 geometria (mapSpain, en 02)
#  6 valor tasado, 7 IPV/IPC/coste salarial, 8 viviendas terminadas y transacciones
#  9 hogares (ECP), 10 ECV 2025 (en 04), 11 Eurostat, 12 OCDE

options(timeout = 900)
ua <- "Mozilla/5.0"
raw <- "data/raw"

bajar <- function(url, destino, forzar = FALSE) {
  dir.create(dirname(destino), recursive = TRUE, showWarnings = FALSE)
  if (file.exists(destino) && !forzar) return(invisible(destino))
  message("  ", basename(destino))
  # algunos servidores rechazan el user agent de R
  res <- system2("curl", c("-sfL", "-A", shQuote(ua), "-o", shQuote(destino), shQuote(url)))
  if (res != 0) stop("No se pudo descargar ", url)
  invisible(destino)
}

# tablas completas del INE en csv (separador ;)
ine_csv <- function(id, destino) bajar(sprintf("https://www.ine.es/jaxiT3/files/t/es/csv_bdsc/%s.csv", id), destino)

# 1 SERPAVI 2011-2024
message("1 SERPAVI")
bajar("https://cdn.mivau.gob.es/portal-web-mivau/vivienda/serpavi/2026-03_09_bd_SERPAVI_2011-2024%20-%20DEFINITIVO%20WEB_v2.xlsx",
      file.path(raw, "serpavi/serpavi_2011-2024.xlsx"))

# 2 Atlas de renta de los hogares: una tabla por provincia y tipo, luego se juntan
message("2 ADRH")
tablas <- jsonlite::fromJSON("https://servicios.ine.es/wstempus/js/ES/TABLAS_OPERACION/353")
adrh <- subset(tablas, Nombre %in% c("Indicadores de renta media y mediana", "Indicadores demográficos"))
for (i in seq_len(nrow(adrh))) {
  tipo <- if (grepl("renta", adrh$Nombre[i])) "renta" else "demo"
  ine_csv(adrh$Id[i], file.path(raw, "adrh", sprintf("%s_%s.csv", tipo, adrh$Id[i])))
}
for (tipo in c("renta", "demo")) {
  f <- file.path(raw, "adrh", sprintf("adrh_%s_municipios.csv", tipo))
  if (!file.exists(f)) {
    partes <- list.files(file.path(raw, "adrh"), sprintf("^%s_\\d+\\.csv$", tipo), full.names = TRUE)
    lineas <- lapply(partes, readLines, encoding = "UTF-8")
    writeLines(c(lineas[[1]][1], unlist(lapply(lineas, `[`, -1))), f, useBytes = TRUE)
  }
}

# 3 Padron
message("3 Padrón")
ine_csv(29005, file.path(raw, "ine/padron_municipios.csv"))
ine_csv(2911,  file.path(raw, "ine/capitales.csv"))  # capitales de provincia

# 4 Viviendas turisticas (experimental, desde 2020)
message("4 Viviendas turísticas")
ine_csv(39363, file.path(raw, "ine/vut_municipios.csv"))
ine_csv(39366, file.path(raw, "ine/vut_pct_municipios.csv"))

# 6 y 8 boletin estadistico del Ministerio de Vivienda
message("6 y 8 Ministerio de Vivienda")
sedal <- c(
  "35103500" = "valor tasado vivienda libre, municipios > 25.000 hab. (trimestral)",
  "35101000" = "valor tasado vivienda libre, CCAA y provincias (trimestral)",
  "32201000" = "viviendas libres terminadas (anual)",
  "32101000" = "viviendas libres terminadas (mensual)",
  "31306000" = "viviendas protegidas, calificaciones definitivas (anual)",
  "340101d0" = "transacciones según residencia del comprador (trimestral)",
  "34010210" = "transacciones de vivienda por municipio (anual)"
)
for (cod in names(sedal)) {
  bajar(sprintf("https://apps.fomento.gob.es/BoletinOnline2/sedal/%s.XLS", cod),
        file.path(raw, "mivau", paste0(cod, ".XLS")))
}

# 7 INE
message("7 Coyuntura INE")
ine_csv(80270, file.path(raw, "ine/ipv_trimestral.csv"))
ine_csv(24077, file.path(raw, "ine/ipc_general.csv"))
ine_csv(24079, file.path(raw, "ine/ipc_alquiler.csv"))
ine_csv(6061,  file.path(raw, "ine/etcl_coste_salarial.csv"))  # ETCL

# 9 hogares (Estadistica Continua de Poblacion)
message("9 Hogares")
ine_csv(60131, file.path(raw, "ine/ecp_hogares.csv"))

# 11 Eurostat EU-SILC
message("11 Eurostat")
dir.create(file.path(raw, "eurostat"), showWarnings = FALSE)
for (cod in c("ilc_lvps08", "ilc_lvho07c", "ilc_lvho02")) {
  f <- file.path(raw, "eurostat", paste0(cod, ".csv"))
  if (!file.exists(f)) {
    message("  ", cod)
    readr::write_csv(eurostat::get_eurostat(cod, time_format = "num", cache = FALSE), f)
  }
}

# 12 OCDE, Affordable Housing Database (PH4.2)
message("12 OCDE")
bajar("https://webfs.oecd.org/els-com/Affordable_Housing_Database/PH4-2-Social-rental-housing-stock.xlsx",
      file.path(raw, "ocde/PH4-2.xlsx"))

message("OK")

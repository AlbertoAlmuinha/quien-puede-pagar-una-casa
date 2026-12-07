# Datos para la web (docs/data)

source("R/00_comun.R")
suppressPackageStartupMessages({ library(sf); library(mapSpain); library(rmapshaper) })

web <- "docs/data"
dir.create(web, recursive = TRUE, showWarnings = FALSE)
r1 <- function(x) round(x, 1)

# indices
read_csv("data/processed/coy_indices.csv", show_col_types = FALSE) |>
  mutate(indice = r1(indice)) |>
  write_csv(file.path(web, "indices.csv"))

# municipios + serie para la ficha del buscador
mun <- read_csv("data/processed/municipios.csv", show_col_types = FALSE)
mun |>
  transmute(cod, nombre, provincia, ccaa, tipologia, comparable,
            poblacion = poblacion_2025, var_pob = r1(var_pob_pct),
            alq_mes = round(alq_mes_2024), alq_m2_2015 = round(alq_m2_2015, 2), alq_m2_2024 = round(alq_m2_2024, 2),
            sube = r1(if_else(comparable, sube_alquiler, NA_real_)),
            esfuerzo = r1(esfuerzo_2024), vut_pct = round(vut_pct_2024, 2)) |>
  write_csv(file.path(web, "municipios.csv"), na = "")

read_csv("data/processed/panel_municipal.csv", show_col_types = FALSE) |>
  semi_join(filter(mun, comparable), by = "cod") |>
  filter(!is.na(alq_m2), anio <= 2024) |>
  transmute(cod, anio, alq_m2 = round(alq_m2, 2)) |>
  write_csv(file.path(web, "serie_alquiler.csv"))

# geometria simplificada en lon/lat (Canarias la recoloca d3)
simplificar <- function(x, keep) {
  ms_simplify(x, keep = keep, keep_shapes = TRUE) |>
    st_set_precision(1e4) |> st_make_valid()
}
municipios_geo <- esp_get_munic_siane(year = 2024, epsg = 4326, moveCAN = FALSE) |>
  transmute(cod = LAU_CODE) |>
  simplificar(keep = 0.06)
st_write(municipios_geo, file.path(web, "municipios.geojson"), delete_dsn = TRUE, quiet = TRUE,
         layer_options = "COORDINATE_PRECISION=4")
provincias_geo <- esp_get_prov(epsg = 4326, moveCAN = FALSE) |>
  transmute(cod_prov = cpro) |>
  simplificar(keep = 0.08)
st_write(provincias_geo, file.path(web, "provincias.geojson"), delete_dsn = TRUE, quiet = TRUE,
         layer_options = "COORDINATE_PRECISION=4")

# poblacion
read_csv("data/processed/coy_poblacion_provincias.csv", show_col_types = FALSE) |>
  transmute(provincia, p2015, p2025, gana, var_pct = r1(var_pct), peso = r1(peso_crecimiento)) |>
  write_csv(file.path(web, "poblacion_provincias.csv"))

# hogares y viviendas
read_csv("data/processed/coy_hogares_viviendas.csv", show_col_types = FALSE) |>
  filter(!is.na(nuevos_hogares)) |>
  select(anio, nuevos_hogares, terminadas, terminadas_libres, terminadas_protegidas) |>
  write_csv(file.path(web, "hogares_viviendas.csv"))

# vivienda social
nombres_es <- c(Netherlands = "Países Bajos", Austria = "Austria", Denmark = "Dinamarca", `United Kingdom` = "Reino Unido",
                France = "Francia", Ireland = "Irlanda", Iceland = "Islandia", Finland = "Finlandia", Switzerland = "Suiza",
                EU = "Media UE", Poland = "Polonia", Slovenia = "Eslovenia", Belgium = "Bélgica", Norway = "Noruega",
                Czechia = "Chequia", Hungary = "Hungría", Germany = "Alemania", `Slovak republic` = "Eslovaquia",
                Italy = "Italia", Latvia = "Letonia", Spain = "España", Estonia = "Estonia", Portugal = "Portugal",
                Lithuania = "Lituania")
read_csv("data/processed/coy_vivienda_social.csv", show_col_types = FALSE) |>
  filter(pais %in% names(nombres_es)) |>
  transmute(pais = nombres_es[pais], pct = r1(pct), anio) |>
  arrange(desc(pct)) |>
  write_csv(file.path(web, "vivienda_social.csv"))

# esfuerzo
read_csv("data/processed/ecv25_esfuerzo.csv", show_col_types = FALSE) |>
  mutate(across(c(esfuerzo_mediano, pct_mas_40), \(x) round(x, 2)), alquiler_mediano = round(alquiler_mediano)) |>
  write_csv(file.path(web, "esfuerzo.csv"))

# jovenes con sus padres
nombres_ue <- c(EU27_2020 = "UE-27", AT = "Austria", BE = "Bélgica", BG = "Bulgaria", CY = "Chipre", CZ = "Chequia",
                DE = "Alemania", DK = "Dinamarca", EE = "Estonia", EL = "Grecia", ES = "España", FI = "Finlandia",
                FR = "Francia", HR = "Croacia", HU = "Hungría", IE = "Irlanda", IT = "Italia", LT = "Lituania",
                LU = "Luxemburgo", LV = "Letonia", MT = "Malta", NL = "Países Bajos", PL = "Polonia", PT = "Portugal",
                RO = "Rumanía", SE = "Suecia", SI = "Eslovenia", SK = "Eslovaquia")
read_csv("data/processed/coy_jovenes_con_padres.csv", show_col_types = FALSE) |>
  filter(!is.na(pct)) |>
  transmute(geo, pais = nombres_ue[geo], sexo, anio, pct = r1(pct)) |>
  write_csv(file.path(web, "jovenes_con_padres.csv"))

# motivos, 26-34 años (INE, modulo ECV 2025)
tribble(
  ~motivo,                                          ~pct, ~grupo,
  "No puede permitirse alquilar",                   34.6, "precio",
  "No puede permitirse comprar",                    12.7, "precio",
  "Está ahorrando para comprar o alquilar",         13.0, "ahorro",
  "No se lo ha planteado",                          23.6, "otro",
  "Podría pagarlo, pero prefiere seguir en casa",    1.9, "otro",
  "Otros motivos",                                  14.2, "otro"
) |>
  write_csv(file.path(web, "motivos.csv"))

message("OK: ", paste(list.files(web), collapse = ", "))
print(file.size(list.files(web, full.names = TRUE)) |> setNames(list.files(web)))

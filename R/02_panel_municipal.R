# Panel municipio x año 2015-2025
# sale: data/processed/panel_municipal.csv, municipios.csv y municipios.gpkg

source("R/00_comun.R")
suppressPackageStartupMessages({ library(readxl); library(sf); library(mapSpain) })

a0 <- 2015; a1 <- 2024
min_viv <- 20   # minimo de viviendas alquiladas para usar la mediana

cod_de <- function(x) str_sub(x, 1, 5)

# ---- SERPAVI ----
# viene separado en pisos (VC) y casas (VU); las medianas no se pueden sumar,
# asi que cada municipio usa el tipo con mas viviendas alquiladas en 2024
f_rds <- "data/raw/serpavi/municipios.rds"   # la hoja tarda mucho en leerse
if (file.exists(f_rds)) {
  serpavi_raw <- readRDS(f_rds)
} else {
  serpavi_raw <- read_excel("data/raw/serpavi/serpavi_2011-2024.xlsx", sheet = "Municipios")
  saveRDS(serpavi_raw, f_rds)
}

serpavi_largo <- serpavi_raw |>
  select(cod = CUMUN, matches("^(BI_ALVHEPCO_T|ALQM2_LV_M_|ALQTBID12_M_)V[CU]_\\d{2}$")) |>
  pivot_longer(-cod, names_to = c("var", "tipo", "anio"),
               names_pattern = "^(.*?)_?(VC|VU)_(\\d{2})$", values_to = "valor") |>
  mutate(var = recode(var, BI_ALVHEPCO_T = "n_viv_alq", ALQM2_LV_M = "alq_m2", ALQTBID12_M = "alq_mes"),
         anio = 2000L + as.integer(anio)) |>
  pivot_wider(names_from = var, values_from = valor)

tipo_ref <- serpavi_largo |>
  filter(anio == a1) |>
  group_by(cod) |>
  slice_max(coalesce(n_viv_alq, 0), n = 1, with_ties = FALSE) |>
  ungroup() |>
  select(cod, tipo_vivienda = tipo)

serpavi <- serpavi_largo |>
  semi_join(tipo_ref, by = c("cod", "tipo" = "tipo_vivienda")) |>
  filter(anio >= a0) |>
  rename(tipo_vivienda = tipo)

# ---- ADRH ----
leer_adrh <- function(f) {
  read_delim(f, delim = ";", col_types = cols(.default = "c"), locale = locale(encoding = "UTF-8")) |>
    rename_with(~ c("municipio", "distrito", "seccion", "indicador", "anio", "valor")) |>
    mutate(cod = cod_de(municipio), anio = as.integer(anio), valor = num_es(valor)) |>
    select(cod, indicador, anio, valor)
}
renta <- leer_adrh("data/raw/adrh/adrh_renta_municipios.csv") |>
  filter(indicador %in% c("Renta neta media por persona", "Renta neta media por hogar")) |>
  mutate(indicador = recode(indicador, "Renta neta media por persona" = "renta_persona",
                            "Renta neta media por hogar" = "renta_hogar")) |>
  pivot_wider(names_from = indicador, values_from = valor)

demo <- leer_adrh("data/raw/adrh/adrh_demo_municipios.csv") |>
  filter(indicador %in% c("Edad media de la población", "Porcentaje de población de 65 y más años",
                          "Tamaño medio del hogar", "Porcentaje de población española")) |>
  mutate(indicador = recode(indicador,
                            "Edad media de la población" = "edad_media",
                            "Porcentaje de población de 65 y más años" = "pct_65",
                            "Tamaño medio del hogar" = "tam_hogar",
                            "Porcentaje de población española" = "pct_espanola")) |>
  pivot_wider(names_from = indicador, values_from = valor) |>
  mutate(pct_extranjera = 100 - pct_espanola, .keep = "unused")

# ---- padron (1 de enero) ----
padron <- read_delim("data/raw/ine/padron_municipios.csv", delim = ";",
                     col_types = cols(.default = "c")) |>
  rename_with(~ c("municipio", "sexo", "anio", "valor")) |>
  filter(sexo == "Total", as.integer(anio) >= a0) |>
  transmute(cod = cod_de(municipio), nombre = str_sub(municipio, 7),
            anio = as.integer(anio), poblacion = num_es(valor))

# ---- viviendas turisticas ----
vut <- read_delim("data/raw/ine/vut_municipios.csv", delim = ";", col_types = cols(.default = "c")) |>
  rename_with(~ c("total", "ccaa", "prov", "municipio", "medida", "periodo", "valor")) |>
  filter(municipio != "", medida == "Viviendas turísticas") |>
  transmute(cod = cod_de(municipio), periodo, vut = num_es(valor))
vut_pct <- read_delim("data/raw/ine/vut_pct_municipios.csv", delim = ";", col_types = cols(.default = "c")) |>
  rename_with(~ c("total", "ccaa", "prov", "municipio", "periodo", "valor")) |>
  filter(municipio != "") |>
  transmute(cod = cod_de(municipio), periodo, vut_pct = num_es(valor))
# un dato por año: mayo, o agosto si no hay mayo
vut_anual <- full_join(vut, vut_pct, by = c("cod", "periodo")) |>
  mutate(anio = as.integer(str_sub(periodo, 1, 4)), mes = str_sub(periodo, 5)) |>
  filter(mes %in% c("M05", "M08")) |>
  group_by(cod, anio) |>
  slice_min(mes, n = 1) |>
  ungroup() |>
  select(cod, anio, vut, vut_pct)

# ---- panel ----
panel <- padron |>
  left_join(serpavi, by = c("cod", "anio")) |>
  left_join(renta,   by = c("cod", "anio")) |>
  left_join(demo,    by = c("cod", "anio")) |>
  left_join(vut_anual, by = c("cod", "anio")) |>
  mutate(
    cod_prov = str_sub(cod, 1, 2),
    fiable   = coalesce(n_viv_alq, 0) >= min_viv,
    # alquiler anual mediano / renta media del hogar
    esfuerzo = if_else(fiable, 100 * 12 * alq_mes / renta_hogar, NA_real_)
  ) |>
  arrange(cod, anio)

stopifnot(!anyDuplicated(select(panel, cod, anio)))

# ---- resumen 2015-2024 por municipio ----
ipc <- read_delim("data/raw/ine/ipc_general.csv", delim = ";", col_types = cols(.default = "c")) |>
  rename_with(~ c("grupo", "tipo", "periodo", "valor")) |>
  filter(tipo == "Índice", valor != "") |>
  mutate(anio = as.integer(str_sub(periodo, 1, 4)), valor = as.numeric(valor)) |>
  group_by(anio) |> summarise(ipc = mean(valor), .groups = "drop")
subida_ipc <- 100 * (ipc$ipc[ipc$anio == a1] / ipc$ipc[ipc$anio == a0] - 1)

ini <- filter(panel, anio == a0); fin <- filter(panel, anio == a1)
pob25 <- filter(panel, anio == 2025) |> select(cod, poblacion_2025 = poblacion)
vut26 <- vut |> filter(periodo == max(periodo)) |> select(cod, vut_2026 = vut)

municipios <- fin |>
  select(cod, cod_prov, nombre, tipo_vivienda, poblacion_2024 = poblacion,
         alq_m2_2024 = alq_m2, alq_mes_2024 = alq_mes, n_viv_alq_2024 = n_viv_alq,
         renta_persona_2024 = renta_persona, renta_hogar_2024 = renta_hogar,
         esfuerzo_2024 = esfuerzo, pct_extranjera_2024 = pct_extranjera, pct_65_2024 = pct_65,
         vut_pct_2024 = vut_pct) |>
  left_join(ini |> select(cod, poblacion_2015 = poblacion, alq_m2_2015 = alq_m2,
                          n_viv_alq_2015 = n_viv_alq, renta_persona_2015 = renta_persona,
                          esfuerzo_2015 = esfuerzo, pct_extranjera_2015 = pct_extranjera),
            by = "cod") |>
  left_join(pob25, by = "cod") |>
  left_join(vut26, by = "cod") |>
  mutate(
    comparable    = coalesce(n_viv_alq_2015, 0) >= min_viv & coalesce(n_viv_alq_2024, 0) >= min_viv,
    sube_alquiler = if_else(comparable, 100 * (alq_m2_2024 / alq_m2_2015 - 1), NA_real_),
    sube_renta    = 100 * (renta_persona_2024 / renta_persona_2015 - 1),
    brecha_pp     = sube_alquiler - sube_renta,
    supera_ipc    = sube_alquiler > subida_ipc,
    supera_renta  = sube_alquiler > sube_renta,
    var_pob_pct   = 100 * (poblacion_2025 / poblacion_2015 - 1),
    var_extranjera_pp = pct_extranjera_2024 - pct_extranjera_2015,
    tramo_tamano  = cut(poblacion_2024, c(0, 10e3, 50e3, 250e3, Inf),
                        labels = c("< 10.000", "10.000–50.000", "50.000–250.000", "> 250.000"), right = FALSE),
    isla = cod_prov %in% c("07", "35", "38")
  )

# ---- geometria, capitales y costa ----
geo <- esp_get_munic_siane(year = 2024, epsg = 3857, moveCAN = FALSE) |>
  transmute(cod = LAU_CODE, ccaa = ine.ccaa.name, provincia = ine.prov.name)

# costa = contorno de España menos las fronteras con PT, FR y AD
pais    <- st_transform(esp_get_country(epsg = 4326, moveCAN = FALSE), 3857)
vecinos <- giscoR::gisco_get_countries(country = c("PT", "FR", "AD"), resolution = "01") |>
  st_transform(3857) |> st_union() |> st_buffer(1500)
costa <- st_cast(st_boundary(pais), "MULTILINESTRING") |> st_difference(vecinos)
geo$costa <- lengths(st_intersects(st_buffer(geo, 200), costa)) > 0

cod_capitales <- read_delim("data/raw/ine/capitales.csv", delim = ";", col_types = cols(.default = "c")) |>
  pull(1) |> cod_de() |> unique() |> setdiff("00000")

municipios <- municipios |>
  left_join(st_drop_geometry(geo), by = "cod") |>
  mutate(
    capital = cod %in% cod_capitales,
    tipologia = case_when(
      capital ~ "Capital de provincia",
      isla    ~ "Isla",
      costa   ~ "Costa",
      poblacion_2024 >= 20e3 ~ "Interior, más de 20.000 hab.",
      TRUE    ~ "Interior, menos de 20.000 hab."
    )
  )

dir.create("data/processed", showWarnings = FALSE)
write_csv(panel, "data/processed/panel_municipal.csv")
write_csv(municipios, "data/processed/municipios.csv")
st_write(left_join(select(geo, cod), municipios, by = "cod"), "data/processed/municipios.gpkg",
         delete_dsn = TRUE, quiet = TRUE)

# ---- comprobaciones ----
message(sprintf("Panel: %s filas, %s municipios, años %s-%s, %s variables",
                format(nrow(panel), big.mark = "."), format(n_distinct(panel$cod), big.mark = "."),
                min(panel$anio), max(panel$anio), ncol(panel)))
message(sprintf("Municipios con alquiler comparable 2015-2024: %d (%.1f %% de la población)",
                sum(municipios$comparable),
                100 * sum(municipios$poblacion_2024[municipios$comparable], na.rm = TRUE) /
                  sum(municipios$poblacion_2024, na.rm = TRUE)))
message(sprintf("IPC %d-%d: +%.1f %%", a0, a1, subida_ipc))
message(sprintf("De ellos, alquiler sube más que el IPC: %.1f %%; más que la renta: %.1f %%",
                100 * mean(municipios$supera_ipc[municipios$comparable]),
                100 * mean(municipios$supera_renta[municipios$comparable], na.rm = TRUE)))
print(municipios |> filter(nombre %in% c("Madrid", "Barcelona", "Málaga", "Valencia")) |>
        select(nombre, alq_m2_2015, alq_m2_2024, sube_alquiler, sube_renta, brecha_pp, esfuerzo_2024, vut_pct_2024))

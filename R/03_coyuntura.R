# Series nacionales y europeas -> data/processed/coy_*.csv

source("R/00_comun.R")
suppressPackageStartupMessages(library(readxl))

leer_ine <- function(f, nombres) {
  read_delim(f, delim = ";", col_types = cols(.default = "c")) |> rename_with(~ nombres)
}
anio_de <- function(p) as.integer(str_sub(p, 1, 4))

# ---- indices 2015 = 100 ----
compra <- leer_ine("data/raw/ine/ipv_trimestral.csv", c("nac", "ccaa", "tipo", "medida", "periodo", "valor")) |>
  filter(nac == "Nacional", is.na(ccaa), tipo == "General", medida == "Índice") |>
  mutate(anio = anio_de(periodo), v = num_es(valor)) |>
  group_by(anio) |> summarise(v = mean(v), trimestres = n(), .groups = "drop")

sueldo <- leer_ine("data/raw/ine/etcl_coste_salarial.csv", c("ccaa", "sector", "comp", "periodo", "valor")) |>
  filter(ccaa == "Total Nacional", comp == "Coste salarial total", str_starts(sector, "B_S")) |>
  mutate(anio = anio_de(periodo), v = num_es(valor)) |>
  group_by(anio) |> summarise(v = mean(v), trimestres = n(), .groups = "drop")

# este fichero viene con punto decimal
ipc <- leer_ine("data/raw/ine/ipc_general.csv", c("grupo", "tipo", "periodo", "valor")) |>
  filter(tipo == "Índice", valor != "") |>
  mutate(anio = anio_de(periodo), v = as.numeric(valor)) |>
  group_by(anio) |> summarise(v = mean(v), meses = n(), .groups = "drop")

# no hay total nacional: media de las CCAA ponderada por viviendas alquiladas
serpavi_ccaa <- read_excel("data/raw/serpavi/serpavi_2011-2024.xlsx", sheet = "CCAA") |>
  filter(!is.na(CCAA)) |>
  select(CCAA, matches("^(BI_ALVHEPCO_TVC|ALQM2_LV_M_VC)_\\d{2}$")) |>
  pivot_longer(-CCAA, names_to = c("var", "anio"), names_pattern = "^(.*)_(\\d{2})$") |>
  pivot_wider(names_from = var, values_from = value) |>
  mutate(anio = 2000L + as.integer(anio))
alquiler <- serpavi_ccaa |>
  filter(!is.na(ALQM2_LV_M_VC)) |>
  group_by(anio) |>
  # Navarra y PV solo desde 2021
  filter(!CCAA %in% c("15", "16")) |>
  summarise(v = weighted.mean(ALQM2_LV_M_VC, BI_ALVHEPCO_TVC), .groups = "drop")

base100 <- function(d, serie) d |> filter(anio >= 2015) |> mutate(serie = serie, indice = 100 * v / v[anio == 2015])
indices <- bind_rows(
  base100(compra, "Comprar vivienda"),
  base100(alquiler, "Alquilar vivienda"),
  base100(sueldo, "Sueldo por trabajador"),
  base100(ipc, "Inflación")
) |>
  # 2026 incompleto
  filter(anio <= 2025) |>
  select(serie, anio, indice)
write_csv(indices, "data/processed/coy_indices.csv")

# ---- poblacion por provincia ----
padron <- leer_ine("data/raw/ine/padron_municipios.csv", c("municipio", "sexo", "anio", "valor")) |>
  filter(sexo == "Total", anio %in% c("2015", "2025")) |>
  mutate(cod_prov = str_sub(municipio, 1, 2), v = num_es(valor))
f_rds <- "data/raw/serpavi/municipios.rds"
serpavi_mun <- if (file.exists(f_rds)) readRDS(f_rds) else
  read_excel("data/raw/serpavi/serpavi_2011-2024.xlsx", sheet = "Municipios")
prov_nombres <- serpavi_mun |> distinct(cod_prov = CPRO, provincia = NPRO)
poblacion_prov <- padron |>
  group_by(cod_prov, anio) |> summarise(v = sum(v, na.rm = TRUE), .groups = "drop") |>
  pivot_wider(names_from = anio, values_from = v, names_prefix = "p") |>
  left_join(prov_nombres, by = "cod_prov") |>
  mutate(gana = p2025 - p2015, var_pct = 100 * gana / p2015,
         peso_crecimiento = 100 * gana / sum(gana)) |>
  arrange(desc(gana))
write_csv(poblacion_prov, "data/processed/coy_poblacion_provincias.csv")

# ---- compraventas (suma de trimestres) ----
f_tr <- "data/raw/mivau/340101d0.XLS"
transacciones <- bind_rows(lapply(excel_sheets(f_tr), function(h) {
  x <- suppressMessages(read_excel(f_tr, sheet = h, col_names = FALSE))
  fila <- which(x[[1]] == "TOTAL NACIONAL")[1]
  v <- suppressWarnings(as.numeric(unlist(x[fila, ])))
  # col 3 total, 5 españoles res., 6 extranjeros res., 8 no residentes
  tibble(trimestre = h, anio = as.integer(str_extract(h, "\\d{4}")),
         total = v[3], espanoles_residentes = v[5], extranjeros_residentes = v[6], no_residentes = v[8])
})) |>
  group_by(anio) |>
  summarise(across(total:no_residentes, sum), trimestres = n(), .groups = "drop")
write_csv(transacciones, "data/processed/coy_transacciones.csv")

# ---- hogares nuevos y viviendas terminadas ----
hogares <- leer_ine("data/raw/ine/ecp_hogares.csv", c("ccaa", "tamano", "fecha", "valor")) |>
  filter(ccaa == "Total Nacional", tamano == "Total", str_starts(fecha, "1 de enero")) |>
  transmute(anio = as.integer(str_extract(fecha, "\\d{4}")), hogares = num_es(valor)) |>
  arrange(anio) |>
  mutate(nuevos_hogares = lead(hogares) - hogares)

terminadas_de <- function(f) {
  x <- as.data.frame(suppressMessages(read_excel(f, col_names = FALSE)))
  cab <- which(apply(x, 1, function(z) "2025" %in% trimws(z)))[1]
  fila <- which(x[[1]] == "TOTAL NACIONAL")[1]
  tibble(anio = as.integer(unlist(x[cab, -1])), v = as.numeric(unlist(x[fila, -1]))) |> filter(!is.na(anio))
}
viviendas <- full_join(
  terminadas_de("data/raw/mivau/32201000.XLS") |> rename(terminadas_libres = v),
  terminadas_de("data/raw/mivau/31306000.XLS") |> rename(terminadas_protegidas = v),
  by = "anio") |>
  mutate(terminadas = terminadas_libres + terminadas_protegidas)

oferta <- left_join(viviendas, select(hogares, anio, nuevos_hogares), by = "anio") |> arrange(anio)
write_csv(oferta, "data/processed/coy_hogares_viviendas.csv")

# ---- Europa ----
eu <- c("EU27_2020", "AT", "BE", "BG", "CY", "CZ", "DE", "DK", "EE", "EL", "ES", "FI", "FR", "HR", "HU",
        "IE", "IT", "LT", "LU", "LV", "MT", "NL", "PL", "PT", "RO", "SE", "SI", "SK")
padres <- read_csv("data/raw/eurostat/ilc_lvps08.csv", show_col_types = FALSE) |>
  filter(age == "Y18-34", geo %in% eu, TIME_PERIOD >= 2010) |>
  select(geo, sexo = sex, anio = TIME_PERIOD, pct = values)
write_csv(padres, "data/processed/coy_jovenes_con_padres.csv")

sobrecarga <- read_csv("data/raw/eurostat/ilc_lvho07c.csv", show_col_types = FALSE) |>
  filter(geo %in% eu, tenure == "RENT_MKT", TIME_PERIOD == max(TIME_PERIOD)) |>
  select(geo, anio = TIME_PERIOD, pct = values)
write_csv(sobrecarga, "data/processed/coy_sobrecarga_alquiler.csv")

social <- as.data.frame(suppressMessages(read_excel("data/raw/ocde/PH4-2.xlsx", sheet = "Figure PH4.2.1", col_names = FALSE)))
col_pais <- which(apply(social, 2, function(z) "Spain" %in% z))[1]
social <- tibble(pais = social[[col_pais]], pct = suppressWarnings(as.numeric(social[[col_pais + 1]])),
                 anio = social[[col_pais + 2]]) |>
  filter(!is.na(pct), !is.na(pais))
write_csv(social, "data/processed/coy_vivienda_social.csv")

# ---- comprobaciones ----
message("Índices 2025 (2015 = 100):")
print(indices |> group_by(serie) |> filter(anio == max(anio)) |> ungroup())
message(sprintf("Madrid + Barcelona = %.0f %% del crecimiento de población 2015-2025",
                sum(poblacion_prov$peso_crecimiento[poblacion_prov$cod_prov %in% c("28", "08")])))
print(tail(oferta, 6))
print(tail(transacciones, 4))
print(padres |> filter(geo %in% c("ES", "EU27_2020"), anio == max(anio)))
print(sobrecarga |> filter(geo %in% c("ES", "EU27_2020")))
print(social |> filter(pais %in% c("Spain", "EU", "Netherlands", "France")))

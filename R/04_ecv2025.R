# ECV 2025 (microdatos INE): esfuerzo en alquiler por edad, sexo y renta

source("R/00_comun.R")

zip <- "data/raw/ecv/datos_2025.zip"
if (!file.exists(zip)) {
  dir.create(dirname(zip), recursive = TRUE, showWarnings = FALSE)
  download.file("https://www.ine.es/ftp/microdatos/ecv/ecv_b2013/datos_2025.zip", zip, mode = "wb")
}

# zip dentro de zip; nos interesan esudb25d/h/r.csv
dir <- "data/raw/ecv/x2025"
if (!dir.exists(dir)) {
  dir.create(dir)
  system2("bsdtar", c("-xf", zip, "-C", dir))
  for (z in list.files(dir, "\\.zip$", recursive = TRUE, full.names = TRUE)) {
    d <- paste0(tools::file_path_sans_ext(z), "_d"); dir.create(d)
    system2("bsdtar", c("-xf", z, "-C", d))
  }
}
leer <- function(t, vars) {
  f <- list.files(dir, sprintf("^esudb25%s\\.csv$", t), recursive = TRUE, full.names = TRUE)[1]
  read_csv(f, col_types = cols(.default = "c"), col_select = any_of(vars), show_col_types = FALSE)
}
num <- function(x) suppressWarnings(as.numeric(x))

d <- leer("d", c("DB030", "DB040", "DB090"))
h <- leer("h", c("HB030", "HB080", "HH021", "HH060", "HY020"))
r <- leer("r", c("RB030", "RB080", "RB090"))

# mediana y quintiles ponderados
wmed <- function(x, w) { o <- order(x); x[o][which(cumsum(w[o]) >= sum(w) / 2)[1]] }
quintil <- function(x, w) {
  o <- order(x); q <- integer(length(x))
  q[o] <- pmin(5L, as.integer(ceiling(5 * cumsum(w[o]) / sum(w)))); q
}

hogares <- h |>
  left_join(d, by = c("HB030" = "DB030")) |>
  left_join(r, by = c("HB080" = "RB030")) |>
  transmute(
    id_hogar = HB030,
    peso     = num(DB090),
    ccaa_cod = DB040,
    tenencia = recode(HH021, "1" = "Propiedad sin hipoteca", "2" = "Propiedad con hipoteca",
                      "3" = "Alquiler a precio de mercado", "4" = "Alquiler inferior al de mercado",
                      "5" = "Cesión gratuita"),
    alquiler_mes = num(HH060),
    renta_hogar  = num(HY020),   # renta de 2024
    edad = 2025 - num(RB080),
    sexo = recode(RB090, "1" = "Hombre", "2" = "Mujer")
  ) |>
  mutate(
    quintil_renta = quintil(renta_hogar, peso),
    tramo_edad = cut(edad, c(0, 35, 50, 65, Inf), right = FALSE,
                     labels = c("Menos de 35", "35 a 49", "50 a 64", "65 y más")),
    esfuerzo = if_else(tenencia == "Alquiler a precio de mercado" & renta_hogar > 0,
                       100 * 12 * alquiler_mes / renta_hogar, NA_real_)
  )
write_csv(hogares, "data/processed/ecv25_hogares.csv")

inquilinos <- filter(hogares, !is.na(esfuerzo))
resumen <- function(df) summarise(df,
  hogares_muestra = n(),
  esfuerzo_mediano = wmed(esfuerzo, peso),
  pct_mas_40 = 100 * sum(peso[esfuerzo > 40]) / sum(peso),
  alquiler_mediano = wmed(alquiler_mes, peso),
  .groups = "drop")

esfuerzo <- bind_rows(
  inquilinos |> resumen() |> mutate(grupo = "Total", valor = "Total"),
  inquilinos |> group_by(valor = as.character(tramo_edad)) |> resumen() |> mutate(grupo = "Edad"),
  inquilinos |> group_by(valor = sexo) |> resumen() |> mutate(grupo = "Sexo"),
  inquilinos |> group_by(valor = as.character(quintil_renta)) |> resumen() |> mutate(grupo = "Quintil de renta")
) |>
  relocate(grupo, valor)
write_csv(esfuerzo, "data/processed/ecv25_esfuerzo.csv")

# tenencia por edad
tenencia_edad <- hogares |>
  filter(!is.na(tramo_edad), !is.na(tenencia)) |>
  count(tramo_edad, tenencia, wt = peso) |>
  group_by(tramo_edad) |> mutate(pct = 100 * n / sum(n)) |> ungroup() |> select(-n)
write_csv(tenencia_edad, "data/processed/ecv25_tenencia_edad.csv")

message(sprintf("ECV 2025: %s hogares; %s en alquiler de mercado",
                format(nrow(hogares), big.mark = "."), format(nrow(inquilinos), big.mark = ".")))
message(sprintf("Hogares en alquiler (mercado + reducido): %.1f %%",
                100 * with(hogares, sum(peso[grepl("^Alquiler", tenencia)], na.rm = TRUE) / sum(peso, na.rm = TRUE))))
print(esfuerzo, n = 20)

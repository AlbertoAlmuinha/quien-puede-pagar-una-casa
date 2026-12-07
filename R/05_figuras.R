# Figuras estaticas (ggplot2) -> figuras/*.png

source("R/00_comun.R")
suppressPackageStartupMessages({ library(sf); library(mapSpain) })

salida <- "figuras"
dir.create(salida, showWarnings = FALSE, recursive = TRUE)
guardar <- function(p, nombre, w = 10, h = 6.2) ggsave(file.path(salida, nombre), p, width = w, height = h, dpi = 220, bg = fondo)

# ---- 1 vivienda, sueldos e inflacion ----
ind <- read_csv("data/processed/coy_indices.csv", show_col_types = FALSE)
colores <- c("Comprar vivienda" = col_viv, "Alquilar vivienda" = col_viv2,
             "Sueldo por trabajador" = col_renta, "Inflación" = col_ipc)
fin <- ind |> group_by(serie) |> filter(anio == max(anio)) |> ungroup() |>
  mutate(etq = sprintf("**%s**<br>%.0f", serie, indice),
         # sueldo e inflacion acaban casi en el mismo valor
         y = indice + case_when(serie == "Inflación" ~ 4.5, serie == "Sueldo por trabajador" ~ -4.5, TRUE ~ 0))

f1 <- ggplot(ind, aes(anio, indice, colour = serie)) +
  geom_hline(yintercept = 100, colour = "grey25", linewidth = .5) +
  geom_line(linewidth = 1.3) +
  geom_point(data = fin, size = 2.6) +
  geom_richtext(data = fin, aes(x = anio + .25, y = y, label = etq), hjust = 0, family = fuente, size = 3.9,
                fill = NA, label.colour = NA, lineheight = .95) +
  annotate("text", x = 2015.1, y = 97, label = "2015 = 100", hjust = 0, family = fuente, size = 3.5, colour = "grey45") +
  scale_colour_manual(values = colores, guide = "none") +
  scale_x_continuous(breaks = seq(2015, 2025, 2), expand = expansion(add = c(.3, 2.6))) +
  scale_y_continuous(breaks = seq(80, 180, 20)) +
  labs(title = "La vivienda ha subido mucho más que los sueldos",
       subtitle = paste0("Evolución desde 2015 del precio de ", pinta("comprar", col_viv), " y de ", pinta("alquilar", "#C25E6B"),
                         " una vivienda, del ", pinta("sueldo por trabajador", col_renta), " y de la ", pinta("inflación", col_ipc)),
       caption = paste("Fuentes: INE (Índice de Precios de Vivienda, Encuesta Trimestral de Coste Laboral, IPC) y Ministerio de Vivienda",
                       "(SERPAVI, alquiler mediano declarado de pisos;\núltimo dato 2024). Medias anuales.", autor)) +
  tema
guardar(f1, "fig1_vivienda_sueldos.png")

# ---- 2 mapa ----
mun <- esp_get_munic_siane(year = 2024, epsg = 4258, moveCAN = TRUE) |>
  select(cod = LAU_CODE) |>
  left_join(read_csv("data/processed/municipios.csv", show_col_types = FALSE), by = "cod")
subida_ipc <- 23.5
mun <- mun |> mutate(clase = cut(sube_alquiler, c(-Inf, subida_ipc, 40, 60, Inf),
                                 labels = c("Menos que la inflación", "Entre +23 % y +40 %", "Entre +40 % y +60 %", "Más del +60 %")))
pal <- c("Menos que la inflación" = col_renta2, "Entre +23 % y +40 %" = "#F2D0D4",
         "Entre +40 % y +60 %" = col_viv2, "Más del +60 %" = col_viv)
prov <- esp_get_prov(epsg = 4258, moveCAN = TRUE)
pct_sobre <- 100 * mean(mun$sube_alquiler[!is.na(mun$sube_alquiler)] > subida_ipc)
# tonos algo mas oscuros para que el texto se lea
leyenda <- paste0(c(pinta("Menos que la inflación", "#5F7A9E"), pinta("Entre +23 % y +40 %", "#D9838E"),
                    pinta("Entre +40 % y +60 %", "#C25E6B"), pinta("Más del +60 %", col_viv)), collapse = " · ")
can_box <- esp_get_can_box(epsg = 4258, moveCAN = TRUE)

f2 <- ggplot() +
  geom_sf(data = mun, aes(fill = clase), colour = NA) +
  geom_sf(data = prov, fill = NA, colour = "white", linewidth = .25) +
  geom_sf(data = can_box, colour = "grey70", linewidth = .3) +
  scale_fill_manual(values = pal, na.value = "#F3F3F3", guide = "none") +
  coord_sf(datum = NA) +
  labs(title = sprintf("En %.0f de cada 10 municipios el alquiler subió más que la inflación", pct_sobre / 10),
       subtitle = paste0("Subida del alquiler mediano por m² entre 2015 y 2024 (la inflación fue del +23,5 %)<br>",
                         leyenda, "<br><span style='color:#A6A6A6;'>**Sin datos suficientes**</span>"),
       caption = paste("Municipios con al menos 20 viviendas alquiladas declaradas en 2015 y en 2024 (1.788, el 86 % de la población).",
                       "País Vasco y Navarra no tienen serie desde 2015.\nFuente: Ministerio de Vivienda (SERPAVI) e INE (IPC).", autor)) +
  tema + theme(panel.grid.major.y = element_blank(), axis.text = element_blank())
guardar(f2, "fig2_mapa_alquiler.png", w = 10, h = 7.6)

# ---- 3 grupos por crecimiento de poblacion ----
gru <- read_csv("data/processed/municipios.csv", show_col_types = FALSE) |>
  filter(comparable, !is.na(var_pob_pct)) |>
  mutate(grupo = ntile(var_pob_pct, 4)) |>
  group_by(grupo) |>
  summarise(desde = min(var_pob_pct), hasta = max(var_pob_pct), mediana = median(sube_alquiler), .groups = "drop") |>
  mutate(sobre = mediana - subida_ipc,
         nombre = c("No crecen", "Crecen poco", "Crecen", "Crecen mucho")[grupo],
         rango = case_when(grupo == 1 ~ sprintf("población hasta %+.1f %%", hasta),
                           grupo == 4 ~ sprintf("población más de %+.1f %%", desde),
                           TRUE ~ sprintf("población de %+.1f a %+.1f %%", desde, hasta)) |> str_replace_all("\\.", ","),
         etiqueta = factor(paste0(nombre, "\n", rango), levels = rev(paste0(nombre, "\n", rango))))
f3 <- ggplot(gru, aes(y = etiqueta)) +
  geom_vline(xintercept = 0, colour = col_renta, linewidth = .9) +
  geom_segment(aes(x = 0, xend = sobre, yend = etiqueta), colour = col_viv, linewidth = 1.1) +
  geom_point(aes(x = sobre), colour = col_viv, size = 5) +
  geom_richtext(aes(x = sobre + 1, label = sprintf("**%+d puntos** <span style='color:#8A8A8A;font-size:10pt'>(subida total: %+d %%)</span>",
                                    as.integer(floor(sobre + .5)), as.integer(floor(mediana + .5)))),
                hjust = 0, family = fuente, size = 4.6, colour = col_viv, fill = NA, label.colour = NA) +
  annotate("text", x = 0.4, y = 4.55, label = "Inflación 2015–2024: +23,5 %", hjust = 0, family = fuente, fontface = "bold",
           size = 3.8, colour = col_renta) +
  scale_x_continuous(limits = c(0, 42), breaks = c(0, 10, 20, 30), labels = \(x) ifelse(x == 0, "0", paste0("+", x)),
                     expand = expansion(mult = c(0, 0))) +
  scale_y_discrete(expand = expansion(add = c(.5, .9))) +
  labs(title = "Donde más crece la población, más supera el alquiler a la inflación",
       subtitle = paste0("Puntos que la subida típica del alquiler supera a la ", pinta("inflación", col_renta),
                         " entre 2015 y 2024, en cuatro grupos de municipios<br>del mismo tamaño según cuánto ha crecido su población"),
       caption = paste("Subida típica: mediana de los municipios del grupo (1.785 municipios con datos comparables). Inflación: IPC, medias anuales.",
                       "\nFuentes: INE (Padrón, IPC) y Ministerio de Vivienda (SERPAVI).", autor)) +
  tema + theme(axis.text.y = element_text(hjust = 1, colour = "#2B2B2B", size = 12, lineheight = 1.1),
               panel.grid.major.y = element_blank(), panel.grid.major.x = element_line(colour = "#ECECEC", linewidth = .35))
guardar(f3, "fig3_grupos_inflacion.png", h = 5.6)

# ---- 4 esfuerzo por quintil ----
esf <- read_csv("data/processed/ecv25_esfuerzo.csv", show_col_types = FALSE) |>
  filter(grupo == "Quintil de renta") |>
  mutate(valor = factor(valor, 1:5, c("El 20 % que\nmenos gana", "2.º", "3.º", "4.º", "El 20 % que\nmás gana")),
         destaca = valor == levels(valor)[1])
f4 <- ggplot(esf, aes(valor, esfuerzo_mediano)) +
  scale_x_discrete() +   # antes de los annotate numericos
  geom_hline(yintercept = 30, linetype = "22", colour = col_renta, linewidth = .5) +
  annotate("text", x = 5.4, y = 31.6, label = "Esfuerzo excesivo: más del 30 %", hjust = 1, family = fuente,
           fontface = "bold", size = 3.6, colour = col_renta) +
  geom_segment(aes(xend = valor, y = 0, yend = esfuerzo_mediano, colour = destaca), linewidth = 1) +
  geom_point(aes(colour = destaca, size = destaca)) +
  geom_text(aes(label = sprintf("%.0f %%", esfuerzo_mediano), colour = destaca), vjust = -1.3, family = fuente,
            fontface = "bold", size = 5) +
  annotate("curve", x = 1.75, xend = 1.18, y = 47, yend = 46.6, curvature = .3, linewidth = .35, colour = "grey45",
           arrow = arrow(length = unit(.15, "cm"))) +
  annotate("text", x = 1.8, y = 47, hjust = 0, family = fuente, size = 3.7, colour = "grey30", lineheight = 1,
           label = sprintf("%.0f %% de estos hogares dedica\nmás del 40 %% de su renta", esf$pct_mas_40[1])) +
  scale_colour_manual(values = c(`TRUE` = col_viv, `FALSE` = col_ipc), guide = "none") +
  scale_size_manual(values = c(`TRUE` = 5.5, `FALSE` = 4), guide = "none") +
  scale_y_continuous(limits = c(0, 53), labels = \(x) paste0(x, " %"), expand = expansion(mult = c(0, .02))) +
  labs(title = "Para los que menos ganan, el alquiler se come casi la mitad de la renta",
       subtitle = paste0("Parte de la renta del hogar que se va en el alquiler (mediana), hogares que alquilan a precio de mercado en 2025,<br>",
                         "según el nivel de renta del hogar. ", pinta("El 20 % que menos gana", col_viv), " supera con mucho el 30 %"),
       caption = paste("Fuente: INE, Encuesta de Condiciones de Vida 2025 (microdatos, 3.642 hogares inquilinos). Quintiles de renta disponible de",
                       "todos los hogares, ponderados.\nLa renta es la del año anterior a la encuesta.", autor)) +
  tema + theme(axis.text.x = element_text(colour = "#2B2B2B", size = 12))
guardar(f4, "fig4_esfuerzo_renta.png")

message("OK: ", paste(list.files(salida), collapse = ", "))

# paleta, tema y funciones comunes

suppressPackageStartupMessages({
  library(dplyr); library(tidyr); library(readr); library(stringr)
  library(ggplot2); library(ggtext)
})

col_viv   <- "#B83A4B"   # vivienda
col_viv2  <- "#D9838E"
col_renta <- "#23395B"   # ingresos
col_ipc   <- "#9A9A9A"
col_renta2 <- "#9DB0C8"
col_ctx   <- "#DDDDDD"
fondo     <- "#FFFFFF"
fuente    <- "Avenir Next Condensed"

tema <- theme_minimal(base_family = fuente, base_size = 14) +
  theme(
    plot.title.position   = "plot",
    plot.caption.position = "plot",
    plot.title    = element_text(face = "bold", size = 19, colour = "#2B2B2B", margin = margin(b = 6)),
    plot.subtitle = element_markdown(colour = "grey35", lineheight = 1.2, margin = margin(b = 16)),
    plot.caption  = element_text(colour = "grey55", size = 9.5, hjust = 0, lineheight = 1.1, margin = margin(t = 14)),
    panel.grid.minor   = element_blank(),
    panel.grid.major.x = element_blank(),
    panel.grid.major.y = element_line(colour = "#ECECEC", linewidth = .35),
    axis.text  = element_text(colour = "grey40"),
    axis.title = element_blank(),
    strip.text = element_text(face = "bold", size = 13, hjust = 0),
    plot.background = element_rect(fill = fondo, colour = NA),
    plot.margin = margin(20, 24, 16, 20)
  )

# texto en negrita y color para los subtitulos (ggtext)
pinta <- function(texto, color) sprintf("<span style='color:%s;'>**%s**</span>", color, texto)

# "14.781,0" -> 14781
num_es <- function(x) as.numeric(str_replace(str_replace_all(x, "\\.", ""), ",", "."))

autor <- "Elaboración: Alberto González Almuiña."

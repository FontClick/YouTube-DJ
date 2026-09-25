/* Script clásico (no módulo): los módulos ES no cargan desde file://, así que este aviso debe ir aparte */
// Si la página se abrió como file://, mostrar el aviso
if (window.location.protocol === "file:") {
    document.getElementById('avisoFile').style.display = "block";
}

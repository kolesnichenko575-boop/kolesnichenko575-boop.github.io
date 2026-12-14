/* Svitlo runtime widget: one line on a product page.
   <script src="https://kolesnichenko575-boop.github.io/widget/embed.js" data-name="EcoFlow DELTA 2" data-wh="1024" data-w="1800" data-surge="2700" async></script>
   Inserts an iframe right after the script tag. Sets no cookies and collects nothing. */
(function () {
  var s = document.currentScript;
  if (!s) return;
  var base = s.src.replace(/embed\.js(\?.*)?$/, "frame.html");
  var p = new URLSearchParams();
  ["name", "wh", "w", "surge", "lang", "color"].forEach(function (k) {
    var v = s.getAttribute("data-" + k);
    if (v) p.set(k, v);
  });
  var f = document.createElement("iframe");
  f.src = base + "?" + p.toString();
  f.title = s.getAttribute("data-lang") === "en" ? "Power station runtime calculator" : "Калькулятор: на скільки вистачить станції";
  f.loading = "lazy";
  f.referrerPolicy = "no-referrer";
  f.setAttribute("sandbox", "allow-scripts allow-same-origin");
  f.style.cssText = "width:100%;max-width:640px;border:0;display:block;height:620px;overflow:hidden";
  var origin = new URL(base).origin;
  window.addEventListener("message", function (e) {
    if (e.origin !== origin || e.source !== f.contentWindow) return;
    var d = e.data;
    if (d && d.svitloWidget === "height" && d.h > 100 && d.h < 4000) f.style.height = d.h + 2 + "px";
  });
  s.parentNode.insertBefore(f, s.nextSibling);
})();

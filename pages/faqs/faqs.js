(function () {
  var list = document.querySelector(".faqList");
  if (!list) return;

  /* CSS owns the open/close animation (see .faqPanel in faqs.css).
     This only flips .is-open / aria-expanded and keeps one item open. */
  list.addEventListener("click", function (event) {
    var trigger = event.target.closest(".faqTrigger");
    if (!trigger || !list.contains(trigger)) return;

    var item = trigger.closest(".faqItem");
    var opening = !item.classList.contains("is-open");

    list.querySelectorAll(".faqItem.is-open").forEach(function (other) {
      if (other === item) return;
      other.classList.remove("is-open");
      other.querySelector(".faqTrigger").setAttribute("aria-expanded", "false");
    });

    item.classList.toggle("is-open", opening);
    trigger.setAttribute("aria-expanded", opening ? "true" : "false");
  });
})();


/* WAREHOUSE PRO - DATA BARANG
   Membaca data produk dari Supabase.
   Mendukung akun dengan beberapa perusahaan.
   Tidak mengubah atau menghapus data database.
*/

(function () {
  const section = document.getElementById("barang");

  if (!section || !window.db) {
    console.error("Bagian Data Barang atau koneksi Supabase belum tersedia.");
    return;
  }

  section.innerHTML = `
    <h3>Data Barang</h3>
    <p class="subtitle">Kelola seluruh persediaan barang gudang Anda.</p>

    <div style="margin:15px 0">
      <label for="wpCompany"><b>Pilih Perusahaan</b></label>
      <select id="wpCompany"
        style="display:block;width:100%;max-width:400px;padding:11px;margin-top:7px;border:1px solid #dce3eb;border-radius:8px">
        <option value="">Memuat perusahaan...</option>
      </select>
    </div>

    <div style="display:flex;gap:10px;flex-wrap:wrap;margin:15px 0">
      <input id="wpSearch" type="search"
        placeholder="Cari nama barang, SKU, atau barcode"
        style="flex:1;min-width:180px;padding:11px;border:1px solid #dce3eb;border-radius:8px">

      <select id="wpCategory"
        style="padding:11px;border:1px solid #dce3eb;border-radius:8px">
        <option value="">Semua kategori</option>
      </select>
    </div>

    <p id="wpMessage" class="subtitle">Memeriksa data...</p>

    <div style="overflow-x:auto">
      <table style="width:100%;border-collapse:collapse;min-width:550px">
        <thead>
          <tr>
            <th>SKU</th>
            <th>Nama Barang</th>
            <th>Kategori</th>
            <th>Satuan</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody id="wpRows">
          <tr><td colspan="5">Memuat data...</td></tr>
        </tbody>
      </table>
    </div>
  `;

  const companySelect = document.getElementById("wpCompany");
  const search = document.getElementById("wpSearch");
  const categorySelect = document.getElementById("wpCategory");
  const message = document.getElementById("wpMessage");
  const rows = document.getElementById("wpRows");

  let products = [];
  let categories = [];
  let units = [];
  let companies = [];

  function safe(value) {
    return String(value ?? "").replace(/[&<>"']/g, function (char) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      }[char];
    });
  }

  function render() {
    const keyword = search.value.trim().toLowerCase();
    const categoryId = categorySelect.value;

    const result = products.filter(function (item) {
      const text = [
        item.name,
        item.sku,
        item.barcode
      ].join(" ").toLowerCase();

      return text.includes(keyword) &&
        (!categoryId || item.category_id === categoryId);
    });

    if (!result.length) {
      rows.innerHTML =
        '<tr><td colspan="5">Belum ada barang yang ditemukan.</td></tr>';
      return;
    }

    rows.innerHTML = result.map(function (item) {
      const category = categories.find(c => c.id === item.category_id);
      const unit = units.find(u => u.id === item.unit_id);

      return `
        <tr>
          <td>${safe(item.sku)}</td>
          <td>${safe(item.name)}</td>
          <td>${safe(category ? category.name : "-")}</td>
          <td>${safe(unit ? unit.abbreviation : "-")}</td>
          <td>
            <span class="status ${item.is_active ? "" : "bad"}">
              ${item.is_active ? "Aktif" : "Nonaktif"}
            </span>
          </td>
        </tr>
      `;
    }).join("");
  }

  async function loadProducts(companyId) {
    products = [];
    categories = [];
    units = [];

    rows.innerHTML =
      '<tr><td colspan="5">Memuat data...</td></tr>';

    categorySelect.innerHTML =
      '<option value="">Semua kategori</option>';

    const [productResult, categoryResult, unitResult] =
      await Promise.all([
        window.db.from("products")
          .select("id,company_id,category_id,unit_id,sku,barcode,name,is_active")
          .eq("company_id", companyId)
          .order("name"),

        window.db.from("categories")
          .select("id,company_id,name")
          .eq("company_id", companyId)
          .order("name"),

        window.db.from("units")
          .select("id,company_id,name,abbreviation")
          .eq("company_id", companyId)
          .order("name")
      ]);

    if (productResult.error) throw productResult.error;
    if (categoryResult.error) throw categoryResult.error;
    if (unitResult.error) throw unitResult.error;

    products = productResult.data || [];
    categories = categoryResult.data || [];
    units = unitResult.data || [];

    categorySelect.innerHTML =
      '<option value="">Semua kategori</option>' +
      categories.map(c =>
        `<option value="${safe(c.id)}">${safe(c.name)}</option>`
      ).join("");

    message.textContent =
      products.length + " barang berhasil dibaca.";

    render();
  }

  async function initialize() {
    try {
      const sessionResult = await window.db.auth.getSession();

      if (sessionResult.error) throw sessionResult.error;

      const session = sessionResult.data.session;

      if (!session) {
        message.textContent = "Silakan login terlebih dahulu.";
        rows.innerHTML =
          '<tr><td colspan="5">Login diperlukan.</td></tr>';
        companySelect.innerHTML =
          '<option value="">Login diperlukan</option>';
        return;
      }

      const memberResult = await window.db
        .from("company_members")
        .select("company_id")
        .eq("user_id", session.user.id);

      if (memberResult.error) throw memberResult.error;

      const companyIds = [
        ...new Set((memberResult.data || [])
          .map(member => member.company_id))
      ];

      if (!companyIds.length) {
        message.textContent =
          "Akun belum memiliki keanggotaan perusahaan.";
        rows.innerHTML =
          '<tr><td colspan="5">Perusahaan tidak ditemukan.</td></tr>';
        return;
      }

      const companyResult = await window.db
        .from("companies")
        .select("id,name")
        .in("id", companyIds)
        .order("name");

      if (companyResult.error) throw companyResult.error;

      companies = companyResult.data || [];

      if (!companies.length) {
        message.textContent = "Perusahaan tidak dapat diakses.";
        return;
      }

      companySelect.innerHTML = companies.map(company =>
        `<option value="${safe(company.id)}">${safe(company.name)}</option>`
      ).join("");

      await loadProducts(companies[0].id);

    } catch (error) {
      console.error("Data Barang:", error);
      message.textContent =
        "Data belum dapat dimuat: " + error.message;
      rows.innerHTML =
        '<tr><td colspan="5">Periksa koneksi dan hak akses database.</td></tr>';
    }
  }

  companySelect.addEventListener("change", async function () {
    if (!this.value) return;

    message.textContent = "Mengganti perusahaan...";
    try {
      await loadProducts(this.value);
    } catch (error) {
      console.error("Data Barang:", error);
      message.textContent =
        "Gagal memuat perusahaan: " + error.message;
      rows.innerHTML =
        '<tr><td colspan="5">Data tidak dapat dimuat.</td></tr>';
    }
  });

  search.addEventListener("input", render);
  categorySelect.addEventListener("change", render);
window.db.auth.onAuthStateChange((event, session) => {
  if (event === 'SIGNED_IN' && session) {
    setTimeout(() => initialize(), 0);
  }
});
  initialize();
})();

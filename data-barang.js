
/* WAREHOUSE PRO - DATA BARANG
   Tambah, lihat, cari, filter, dan edit data barang melalui Supabase.
   Mendukung akun dengan beberapa perusahaan.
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
      <select id="wpCompany" style="display:block;width:100%;max-width:400px;padding:11px;margin-top:7px;border:1px solid #dce3eb;border-radius:8px">
        <option value="">Memuat perusahaan...</option>
      </select>
    </div>

    <div style="display:flex;gap:10px;flex-wrap:wrap;margin:15px 0">
      <input id="wpSearch" type="search" placeholder="Cari nama barang, SKU, atau barcode" style="flex:1;min-width:180px;padding:11px;border:1px solid #dce3eb;border-radius:8px">
      <select id="wpCategory" style="padding:11px;border:1px solid #dce3eb;border-radius:8px">
        <option value="">Semua kategori</option>
      </select>
    </div>

    <p id="wpMessage" class="subtitle">Memeriksa data...</p>

    <button id="wpAddButton" type="button" style="padding:11px 18px;margin:12px 0;background:#17324f;color:white;border:0;border-radius:8px;font-weight:bold">
      + Tambah Barang
    </button>

    <form id="wpAddForm" style="display:none;padding:15px;border:1px solid #ddd;border-radius:10px;margin:12px 0">
      <h3 id="wpFormTitle">Tambah Barang Baru</h3>

      <label>SKU / Kode Barang</label>
      <input id="wpNewSku" required style="display:block;width:100%;padding:10px;margin:6px 0 12px">

      <label>Nama Barang</label>
      <input id="wpNewName" required style="display:block;width:100%;padding:10px;margin:6px 0 12px">

      <label>Barcode (opsional)</label>
      <input id="wpNewBarcode" style="display:block;width:100%;padding:10px;margin:6px 0 12px">

      <label>Kategori</label>
      <select id="wpNewCategory" style="display:block;width:100%;padding:10px;margin:6px 0 12px"></select>

      <label>Satuan</label>
      <select id="wpNewUnit" required style="display:block;width:100%;padding:10px;margin:6px 0 12px"></select>

      <label>Harga Beli</label>
      <input id="wpNewPurchase" type="number" min="0" placeholder="0" style="display:block;width:100%;padding:10px;margin:6px 0 12px">

      <label>Harga Jual</label>
      <input id="wpNewSale" type="number" min="0" placeholder="0" style="display:block;width:100%;padding:10px;margin:6px 0 12px">

      <label>Stok Minimum</label>
      <input id="wpNewMinimum" type="number" min="0" placeholder="0" style="display:block;width:100%;padding:10px;margin:6px 0 12px">

      <label>Deskripsi</label>
      <textarea id="wpNewDescription" style="display:block;width:100%;padding:10px;margin:6px 0 12px"></textarea>

      <button id="wpSaveButton" type="submit" style="padding:11px 18px;background:#16834a;color:white;border:0;border-radius:8px">
        Simpan Barang
      </button>

      <button id="wpCancelAdd" type="button" style="padding:11px 18px;margin-left:5px">
        Batal
      </button>
    </form>

    <div style="overflow-x:auto">
      <table style="width:100%;border-collapse:collapse;min-width:620px">
        <thead>
          <tr>
            <th>SKU</th>
            <th>Nama Barang</th>
            <th>Kategori</th>
            <th>Satuan</th>
            <th>Status</th>
            <th>Aksi</th>
          </tr>
        </thead>
        <tbody id="wpRows">
          <tr><td colspan="6">Memuat data...</td></tr>
        </tbody>
      </table>
    </div>
  `;

  const companySelect = document.getElementById("wpCompany");
  const search = document.getElementById("wpSearch");
  const categorySelect = document.getElementById("wpCategory");
  const message = document.getElementById("wpMessage");
  const rows = document.getElementById("wpRows");

  const addButton = document.getElementById("wpAddButton");
  const addForm = document.getElementById("wpAddForm");
  const cancelAdd = document.getElementById("wpCancelAdd");
  const saveButton = document.getElementById("wpSaveButton");
  const formTitle = document.getElementById("wpFormTitle");

  const newSku = document.getElementById("wpNewSku");
  const newName = document.getElementById("wpNewName");
  const newBarcode = document.getElementById("wpNewBarcode");
  const newCategory = document.getElementById("wpNewCategory");
  const newUnit = document.getElementById("wpNewUnit");
  const newPurchase = document.getElementById("wpNewPurchase");
  const newSale = document.getElementById("wpNewSale");
  const newMinimum = document.getElementById("wpNewMinimum");
  const newDescription = document.getElementById("wpNewDescription");

  let products = [];
  let categories = [];
  let units = [];
  let currentUserId = null;
  let currentRole = "viewer";
  let editingId = null;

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

  function canEdit() {
    return ["owner", "admin", "warehouse_staff"].includes(currentRole);
  }

  function canEditCode() {
    return ["owner", "admin"].includes(currentRole);
  }

  function resetForm() {
    editingId = null;
    addForm.reset();
    formTitle.textContent = "Tambah Barang Baru";
    saveButton.textContent = "Simpan Barang";
    newSku.disabled = false;
    newBarcode.disabled = false;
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

    message.textContent = result.length +
      " barang berhasil dibaca.";

    if (!result.length) {
      rows.innerHTML =
        '<tr><td colspan="6">Belum ada barang yang ditemukan.</td></tr>';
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
          <td>
            ${canEdit() ? `<button type="button" class="wpEditButton" data-id="${safe(item.id)}">Edit</button>` : "—"}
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
      '<tr><td colspan="6">Memuat data...</td></tr>';

    categorySelect.innerHTML =
      '<option value="">Semua kategori</option>';

    newCategory.innerHTML =
      '<option value="">Tanpa kategori</option>';

    newUnit.innerHTML =
      '<option value="">Pilih satuan</option>';

    const [productResult, categoryResult, unitResult] =
      await Promise.all([
        window.db.from("products")
          .select("id,company_id,category_id,unit_id,sku,barcode,name,purchase_price,sale_price,minimum_stock,description,is_active")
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
      categories.map(function (item) {
        return `<option value="${safe(item.id)}">${safe(item.name)}</option>`;
      }).join("");

    newCategory.innerHTML =
      '<option value="">Tanpa kategori</option>' +
      categories.map(function (item) {
        return `<option value="${safe(item.id)}">${safe(item.name)}</option>`;
      }).join("");

    newUnit.innerHTML =
      '<option value="">Pilih satuan</option>' +
      units.map(function (item) {
        return `<option value="${safe(item.id)}">${safe(item.name)} (${safe(item.abbreviation)})</option>`;
      }).join("");

    render();

    message.textContent =
      products.length + " barang berhasil dibaca.";
  }

  async function loadRole(companyId) {
    const { data, error } = await window.db
      .from("company_members")
      .select("role")
      .eq("company_id", companyId)
      .eq("user_id", currentUserId)
      .maybeSingle();

    if (error) throw error;

    currentRole = data ? data.role : "viewer";
    addButton.style.display = canEdit() ? "" : "none";
  }

  async function initialize() {
    try {
      message.textContent = "Memeriksa akun...";

      const { data: userData, error: userError } =
        await window.db.auth.getUser();

      if (userError) throw userError;

      const user = userData.user;

      if (!user) {
        message.textContent = "Silakan login terlebih dahulu.";
        rows.innerHTML =
          '<tr><td colspan="6">Login diperlukan.</td></tr>';
        addButton.style.display = "none";
        return;
      }

      currentUserId = user.id;

      const { data: memberships, error: memberError } =
        await window.db
          .from("company_members")
          .select("company_id,role")
          .eq("user_id", user.id);

      if (memberError) throw memberError;

      const companyIds = (memberships || []).map(
        item => item.company_id
      );

      if (!companyIds.length) {
        companySelect.innerHTML =
          '<option value="">Belum memiliki perusahaan</option>';
        message.textContent =
          "Akun ini belum terdaftar sebagai anggota perusahaan.";
        rows.innerHTML =
          '<tr><td colspan="6">Tidak ada perusahaan.</td></tr>';
        addButton.style.display = "none";
        return;
      }

      const { data: companyData, error: companyError } =
        await window.db
          .from("companies")
          .select("id,name")
          .in("id", companyIds)
          .order("name");

      if (companyError) throw companyError;

      const companies = companyData || [];

      if (!companies.length) {
        message.textContent = "Perusahaan tidak dapat dimuat.";
        return;
      }

      companySelect.innerHTML = companies.map(function (company) {
        return `<option value="${safe(company.id)}">${safe(company.name)}</option>`;
      }).join("");

      await loadRole(companies[0].id);
      await loadProducts(companies[0].id);

    } catch (error) {
      console.error("Data Barang:", error);
      message.textContent =
        "Data belum dapat dimuat: " + error.message;
      rows.innerHTML =
        '<tr><td colspan="6">Periksa koneksi dan hak akses database.</td></tr>';
    }
  }

  addButton.addEventListener("click", function () {
    if (!companySelect.value) {
      alert("Pilih perusahaan terlebih dahulu.");
      return;
    }

    if (!canEdit()) {
      alert("Akun ini hanya memiliki izin melihat data.");
      return;
    }

    resetForm();
    addForm.style.display = "block";
  });

  cancelAdd.addEventListener("click", function () {
    resetForm();
    addForm.style.display = "none";
  });

  companySelect.addEventListener("change", async function () {
    if (!this.value) return;

    message.textContent = "Mengganti perusahaan...";

    try {
      resetForm();
      addForm.style.display = "none";

      await loadRole(this.value);
      await loadProducts(this.value);

    } catch (error) {
      console.error("Gagal memuat perusahaan:", error);
      message.textContent =
        "Gagal memuat perusahaan: " + error.message;
    }
  });

  rows.addEventListener("click", function (event) {
    const button = event.target.closest(".wpEditButton");

    if (!button || !canEdit()) return;

    const item = products.find(
      product => product.id === button.dataset.id
    );

    if (!item) return;

    editingId = item.id;

    formTitle.textContent = "Edit Data Barang";
    saveButton.textContent = "Simpan Perubahan";

    newSku.value = item.sku || "";
    newName.value = item.name || "";
    newBarcode.value = item.barcode || "";
    newCategory.value = item.category_id || "";
    newUnit.value = item.unit_id || "";
    newPurchase.value = item.purchase_price ?? 0;
    newSale.value = item.sale_price ?? 0;
    newMinimum.value = item.minimum_stock ?? 0;
    newDescription.value = item.description || "";

    newSku.disabled = !canEditCode();
    newBarcode.disabled = !canEditCode();

    addForm.style.display = "block";
    addForm.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  });

  search.addEventListener("input", render);
  categorySelect.addEventListener("change", render);

  addForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    const companyId = companySelect.value;

    if (!companyId) {
      alert("Pilih perusahaan terlebih dahulu.");
      return;
    }

    if (!newUnit.value) {
      alert("Pilih satuan barang terlebih dahulu.");
      return;
    }

    const dataBarang = {
      company_id: companyId,
      sku: newSku.value.trim(),
      name: newName.value.trim(),
      barcode: newBarcode.value.trim() || null,
      category_id: newCategory.value || null,
      unit_id: newUnit.value,
      purchase_price: Number(newPurchase.value || 0),
      sale_price: Number(newSale.value || 0),
      minimum_stock: Number(newMinimum.value || 0),
      description: newDescription.value.trim()
    };

    if (!dataBarang.sku || !dataBarang.name) {
      alert("SKU dan Nama Barang wajib diisi.");
      return;
    }

    saveButton.disabled = true;
    saveButton.textContent = "Menyimpan...";

    try {
      if (editingId) {
        const updateData = { ...dataBarang };

        if (!canEditCode()) {
          delete updateData.sku;
          delete updateData.barcode;
        }

        const { data: updated, error } = await window.db
          .from("products")
          .update(updateData)
          .eq("id", editingId)
          .eq("company_id", companyId)
          .select("id")
          .maybeSingle();

        if (error) throw error;

        if (!updated) {
          throw new Error(
            "Data tidak berubah. Periksa hak akses akun atau muat ulang halaman."
          );
        }

        alert("Data barang berhasil diperbarui!");

      } else {
        const { error } = await window.db
          .from("products")
          .insert(dataBarang);

        if (error) throw error;

        alert("Barang berhasil disimpan!");
      }

      resetForm();
      addForm.style.display = "none";

      await loadProducts(companyId);

    } catch (error) {
      console.error("Simpan data barang:", error);
      alert("Gagal menyimpan data barang: " + error.message);

    } finally {
      saveButton.disabled = false;
      saveButton.textContent = editingId
        ? "Simpan Perubahan"
        : "Simpan Barang";
    }
  });

  initialize();

})();

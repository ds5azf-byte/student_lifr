/* ================================================================
 * 학생생활지도 - 학생 개인별 누계표
 * 순수 클라이언트 앱 (localStorage 저장, 서버 불필요)
 * ================================================================ */
(function () {
  "use strict";

  const STORAGE_KEY = "student_life_guidance_v1";

  /* ---------- 데이터 계층 ---------- */
  // students: [{ id, name, no, attendance:[], subject:[], behavior:[],
  //              peer:[], family:{}, academic:{}, etc:[] }]
  let state = load();
  let selectedId = null;
  let activeTab = "attendance";

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { students: [] };
      const data = JSON.parse(raw);
      if (!data || !Array.isArray(data.students)) return { students: [] };
      return data;
    } catch (e) {
      console.error("데이터 로드 실패", e);
      return { students: [] };
    }
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      console.error("저장 실패", e);
      toast("저장에 실패했습니다. 저장공간을 확인하세요.");
    }
  }

  function uid() {
    return "id" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function getStudent(id) {
    return state.students.find((s) => s.id === id) || null;
  }

  function ensureCollections(s) {
    s.attendance = s.attendance || [];
    s.subject = s.subject || [];
    s.behavior = s.behavior || [];
    s.peer = s.peer || [];
    s.family = s.family || {};
    s.academic = s.academic || {};
    s.etc = s.etc || [];
    return s;
  }

  /* ---------- 유틸 ---------- */
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function today() {
    const d = new Date();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${d.getFullYear()}-${m}-${day}`;
  }

  let toastTimer;
  function toast(msg) {
    const el = $("#toast");
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (el.hidden = true), 2200);
  }

  function byDateDesc(a, b) {
    return (b.date || "").localeCompare(a.date || "") || (b.id || "").localeCompare(a.id || "");
  }

  /* ---------- 학생 목록 렌더 ---------- */
  function renderStudentList() {
    const ul = $("#studentList");
    const q = ($("#studentSearch").value || "").trim().toLowerCase();
    const list = state.students
      .slice()
      .sort((a, b) => {
        const na = parseInt(a.no, 10), nb = parseInt(b.no, 10);
        if (!isNaN(na) && !isNaN(nb) && na !== nb) return na - nb;
        return (a.name || "").localeCompare(b.name || "", "ko");
      })
      .filter((s) => {
        if (!q) return true;
        return (s.name || "").toLowerCase().includes(q) || (s.no || "").toLowerCase().includes(q);
      });

    $("#studentCount").textContent = state.students.length + "명";

    if (list.length === 0) {
      ul.innerHTML = `<li class="empty-row" style="cursor:default;justify-content:center;color:var(--muted);">${
        state.students.length ? "검색 결과 없음" : "학생을 추가하세요"
      }</li>`;
      return;
    }

    ul.innerHTML = list
      .map((s) => {
        const behCount = (s.behavior || []).length;
        const flag = behCount ? `<span class="s-flag" title="문제행동 기록">⚠ ${behCount}</span>` : "";
        return `<li data-id="${s.id}" class="${s.id === selectedId ? "active" : ""}">
          <span><span class="s-name">${esc(s.name)}</span>${
            s.no ? `<span class="s-no">${esc(s.no)}번</span>` : ""
          }</span>
          ${flag}
        </li>`;
      })
      .join("");
  }

  /* ---------- 상세 렌더 ---------- */
  function renderDetail() {
    const s = getStudent(selectedId);
    const empty = $("#emptyState");
    const detail = $("#studentDetail");

    if (!s) {
      empty.hidden = false;
      detail.hidden = true;
      return;
    }
    ensureCollections(s);
    empty.hidden = true;
    detail.hidden = false;

    $("#detailName").textContent = s.name;
    const parts = [];
    if (s.no) parts.push(`번호 ${esc(s.no)}`);
    parts.push(`기록 ${(s.attendance.length + s.subject.length + s.behavior.length + s.peer.length + s.etc.length)}건`);
    $("#detailMeta").innerHTML = parts.join(" · ");

    renderAttendance(s);
    renderSubject(s);
    renderBehavior(s);
    renderPeer(s);
    renderFamily(s);
    renderAcademic(s);
    renderEtc(s);
  }

  function emptyRow(cols, text) {
    return `<tr class="empty-row"><td colspan="${cols}">${text || "기록이 없습니다."}</td></tr>`;
  }

  function actButtons(kind, id) {
    return `<button class="btn btn-ghost btn-sm" data-edit="${kind}" data-id="${id}" style="background:var(--accent);color:var(--primary-dark);border:1px solid var(--border);">수정</button>
      <button class="btn btn-danger btn-sm" data-del="${kind}" data-id="${id}">삭제</button>`;
  }

  /* 1. 출결 */
  function renderAttendance(s) {
    const counts = {};
    s.attendance.forEach((r) => (counts[r.type] = (counts[r.type] || 0) + 1));
    const order = ["출석", "지각", "조퇴", "병지각", "병조퇴", "결과", "결석"];
    const chips = order
      .map((t) => {
        const c = counts[t] || 0;
        const warn = t !== "출석" && c > 0 ? " warn" : "";
        return `<span class="chip${warn}">${t} <b>${c}</b></span>`;
      })
      .join("");
    $("#attSummary").innerHTML = `<span class="chip">총 <b>${s.attendance.length}</b>건</span>` + chips;

    const rows = s.attendance.slice().sort(byDateDesc);
    $("#attTable tbody").innerHTML = rows.length
      ? rows
          .map(
            (r) => `<tr>
        <td>${esc(r.date)}</td>
        <td><span class="tag t-${esc(r.type)}">${esc(r.type)}</span></td>
        <td>${esc(r.note)}</td>
        <td class="act">${actButtons("attendance", r.id)}</td>
      </tr>`
          )
          .join("")
      : emptyRow(4);
  }

  /* 2. 교과별 */
  function renderSubject(s) {
    // 교과별 누계
    const bySubj = {};
    s.subject.forEach((r) => {
      bySubj[r.subject] = bySubj[r.subject] || {};
      bySubj[r.subject][r.type] = (bySubj[r.subject][r.type] || 0) + 1;
    });
    const chips = Object.keys(bySubj)
      .sort((a, b) => a.localeCompare(b, "ko"))
      .map((sub) => {
        const detail = Object.entries(bySubj[sub])
          .map(([t, c]) => `${t}${c}`)
          .join(" ");
        return `<span class="chip">${esc(sub)} <b>${detail}</b></span>`;
      })
      .join("");
    $("#subjSummary").innerHTML =
      `<span class="chip">총 <b>${s.subject.length}</b>건</span>` + (chips || `<span class="chip">교과 기록 없음</span>`);

    const rows = s.subject.slice().sort(byDateDesc);
    $("#subjTable tbody").innerHTML = rows.length
      ? rows
          .map(
            (r) => `<tr>
        <td>${esc(r.date)}</td>
        <td>${esc(r.subject)}</td>
        <td><span class="tag t-${esc(r.type)}">${esc(r.type)}</span></td>
        <td>${esc(r.note)}</td>
        <td class="act">${actButtons("subject", r.id)}</td>
      </tr>`
          )
          .join("")
      : emptyRow(5);
  }

  /* 3. 문제행동 */
  function renderBehavior(s) {
    const counts = {};
    s.behavior.forEach((r) => (counts[r.type] = (counts[r.type] || 0) + 1));
    const types = ["교칙위반", "학교폭력", "교권침해", "기타"];
    const chips = types
      .map((t) => `<span class="chip${(counts[t] || 0) > 0 ? " warn" : ""}">${t} <b>${counts[t] || 0}</b></span>`)
      .join("");
    $("#behSummary").innerHTML = `<span class="chip">총 <b>${s.behavior.length}</b>건</span>` + chips;

    const rows = s.behavior.slice().sort(byDateDesc);
    $("#behTable tbody").innerHTML = rows.length
      ? rows
          .map(
            (r) => `<tr>
        <td>${esc(r.date)}</td>
        <td><span class="tag t-${esc(r.type)}">${esc(r.type)}</span></td>
        <td>${esc(r.content)}</td>
        <td>${esc(r.action)}</td>
        <td class="act">${actButtons("behavior", r.id)}</td>
      </tr>`
          )
          .join("")
      : emptyRow(5);
  }

  /* 4. 교우관계 */
  function renderPeer(s) {
    const rows = s.peer.slice().sort(byDateDesc);
    $("#peerTable tbody").innerHTML = rows.length
      ? rows
          .map(
            (r) => `<tr>
        <td>${esc(r.date)}</td>
        <td><span class="tag">${esc(r.type)}</span></td>
        <td>${esc(r.content)}</td>
        <td class="act">${actButtons("peer", r.id)}</td>
      </tr>`
          )
          .join("")
      : emptyRow(4);
  }

  /* 5. 가정환경 */
  function renderFamily(s) {
    const f = s.family || {};
    $("#famFather").value = f.father || "";
    $("#famMother").value = f.mother || "";
    $("#famSiblings").value = f.siblings || "";
    $("#famResidence").value = f.residence || "";
    $("#famGuardian").value = f.guardian || "";
    $("#famEmergency").value = f.emergency || "";
    $("#famNote").value = f.note || "";
  }

  /* 6. 학업현황 */
  function renderAcademic(s) {
    const a = s.academic || {};
    $("#acaCareerStudent").value = a.careerStudent || "";
    $("#acaCareerParent").value = a.careerParent || "";
    $("#acaSchool").value = a.school || "";
    $("#acaStrong").value = a.strong || "";
    $("#acaWeak").value = a.weak || "";
    $("#acaAttitude").value = a.attitude || "";
    $("#acaNote").value = a.note || "";
  }

  /* 7. 기타 */
  function renderEtc(s) {
    const rows = s.etc.slice().sort(byDateDesc);
    $("#etcTable tbody").innerHTML = rows.length
      ? rows
          .map(
            (r) => `<tr>
        <td>${esc(r.date)}</td>
        <td>${esc(r.title)}</td>
        <td>${esc(r.content)}</td>
        <td class="act">${actButtons("etc", r.id)}</td>
      </tr>`
          )
          .join("")
      : emptyRow(4);
  }

  function renderAll() {
    renderStudentList();
    renderDetail();
  }

  /* ---------- 학생 CRUD ---------- */
  function addStudent() {
    const nameEl = $("#newStudentName");
    const noEl = $("#newStudentNo");
    const name = nameEl.value.trim();
    if (!name) {
      toast("학생 이름을 입력하세요.");
      nameEl.focus();
      return;
    }
    const s = ensureCollections({ id: uid(), name, no: noEl.value.trim() });
    state.students.push(s);
    save();
    selectedId = s.id;
    activeTab = "attendance";
    setActiveTab(activeTab);
    nameEl.value = "";
    noEl.value = "";
    renderAll();
    nameEl.focus();
    toast(`'${name}' 학생을 추가했습니다.`);
  }

  function deleteStudent() {
    const s = getStudent(selectedId);
    if (!s) return;
    if (!confirm(`'${s.name}' 학생의 모든 기록을 삭제합니다. 계속할까요?`)) return;
    state.students = state.students.filter((x) => x.id !== selectedId);
    selectedId = null;
    save();
    renderAll();
    toast("삭제되었습니다.");
  }

  function renameStudent() {
    const s = getStudent(selectedId);
    if (!s) return;
    openModal("학생 정보 수정", [
      { key: "name", label: "이름", value: s.name, required: true },
      { key: "no", label: "번호", value: s.no || "" },
    ], (vals) => {
      if (!vals.name.trim()) {
        toast("이름은 필수입니다.");
        return false;
      }
      s.name = vals.name.trim();
      s.no = vals.no.trim();
      save();
      renderAll();
      toast("수정되었습니다.");
      return true;
    });
  }

  /* ---------- 기록 추가 핸들러 ---------- */
  function bindRecordForms() {
    $("#attForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const s = getStudent(selectedId);
      if (!s) return;
      s.attendance.push({
        id: uid(),
        date: $("#attDate").value || today(),
        type: $("#attType").value,
        note: $("#attNote").value.trim(),
      });
      save();
      $("#attNote").value = "";
      renderAll();
      toast("출결 기록을 추가했습니다.");
    });

    $("#subjForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const s = getStudent(selectedId);
      if (!s) return;
      s.subject.push({
        id: uid(),
        date: $("#subjDate").value || today(),
        subject: $("#subjName").value.trim(),
        type: $("#subjType").value,
        note: $("#subjNote").value.trim(),
      });
      save();
      $("#subjNote").value = "";
      renderAll();
      toast("교과별 기록을 추가했습니다.");
    });

    $("#behForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const s = getStudent(selectedId);
      if (!s) return;
      s.behavior.push({
        id: uid(),
        date: $("#behDate").value || today(),
        type: $("#behType").value,
        content: $("#behContent").value.trim(),
        action: $("#behAction").value.trim(),
      });
      save();
      $("#behContent").value = "";
      $("#behAction").value = "";
      renderAll();
      toast("문제행동 기록을 추가했습니다.");
    });

    $("#peerForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const s = getStudent(selectedId);
      if (!s) return;
      s.peer.push({
        id: uid(),
        date: $("#peerDate").value || today(),
        type: $("#peerType").value,
        content: $("#peerContent").value.trim(),
      });
      save();
      $("#peerContent").value = "";
      renderAll();
      toast("교우관계 기록을 추가했습니다.");
    });

    $("#etcForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const s = getStudent(selectedId);
      if (!s) return;
      s.etc.push({
        id: uid(),
        date: $("#etcDate").value || today(),
        title: $("#etcTitle").value.trim(),
        content: $("#etcContent").value.trim(),
      });
      save();
      $("#etcTitle").value = "";
      $("#etcContent").value = "";
      renderAll();
      toast("기타 기록을 추가했습니다.");
    });

    // 가정환경 저장 (전체 필드형)
    $("#familyForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const s = getStudent(selectedId);
      if (!s) return;
      s.family = {
        father: $("#famFather").value.trim(),
        mother: $("#famMother").value.trim(),
        siblings: $("#famSiblings").value.trim(),
        residence: $("#famResidence").value.trim(),
        guardian: $("#famGuardian").value.trim(),
        emergency: $("#famEmergency").value.trim(),
        note: $("#famNote").value.trim(),
      };
      save();
      toast("가정환경 정보를 저장했습니다.");
    });

    // 학업현황 저장
    $("#academicForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const s = getStudent(selectedId);
      if (!s) return;
      s.academic = {
        careerStudent: $("#acaCareerStudent").value.trim(),
        careerParent: $("#acaCareerParent").value.trim(),
        school: $("#acaSchool").value.trim(),
        strong: $("#acaStrong").value.trim(),
        weak: $("#acaWeak").value.trim(),
        attitude: $("#acaAttitude").value.trim(),
        note: $("#acaNote").value.trim(),
      };
      save();
      toast("학업현황 정보를 저장했습니다.");
    });
  }

  /* ---------- 기록 수정/삭제 (이벤트 위임) ---------- */
  const editSchemas = {
    attendance: (r) => [
      { key: "date", label: "일자", type: "date", value: r.date },
      { key: "type", label: "구분", type: "select", value: r.type, options: ["출석", "지각", "조퇴", "병지각", "병조퇴", "결과", "결석"] },
      { key: "note", label: "사유/비고", value: r.note },
    ],
    subject: (r) => [
      { key: "date", label: "일자", type: "date", value: r.date },
      { key: "subject", label: "교과명", value: r.subject, required: true },
      { key: "type", label: "출결", type: "select", value: r.type, options: ["출석", "지각", "조퇴", "결과", "결석"] },
      { key: "note", label: "비고", value: r.note },
    ],
    behavior: (r) => [
      { key: "date", label: "일자", type: "date", value: r.date },
      { key: "type", label: "유형", type: "select", value: r.type, options: ["교칙위반", "학교폭력", "교권침해", "기타"] },
      { key: "content", label: "내용", value: r.content, required: true },
      { key: "action", label: "조치사항", value: r.action },
    ],
    peer: (r) => [
      { key: "date", label: "일자", type: "date", value: r.date },
      { key: "type", label: "구분", type: "select", value: r.type, options: ["친한친구", "갈등관계", "소속모둠", "관찰사항"] },
      { key: "content", label: "내용", value: r.content, required: true },
    ],
    etc: (r) => [
      { key: "date", label: "일자", type: "date", value: r.date },
      { key: "title", label: "제목/구분", value: r.title },
      { key: "content", label: "내용", value: r.content, required: true },
    ],
  };

  function handleTableClick(e) {
    const editBtn = e.target.closest("[data-edit]");
    const delBtn = e.target.closest("[data-del]");
    const s = getStudent(selectedId);
    if (!s) return;

    if (delBtn) {
      const kind = delBtn.getAttribute("data-del");
      const id = delBtn.getAttribute("data-id");
      if (!confirm("이 기록을 삭제할까요?")) return;
      s[kind] = s[kind].filter((r) => r.id !== id);
      save();
      renderAll();
      toast("삭제되었습니다.");
      return;
    }

    if (editBtn) {
      const kind = editBtn.getAttribute("data-edit");
      const id = editBtn.getAttribute("data-id");
      const rec = s[kind].find((r) => r.id === id);
      if (!rec) return;
      const fields = editSchemas[kind](rec);
      openModal("기록 수정", fields, (vals) => {
        for (const f of fields) {
          if (f.required && !String(vals[f.key]).trim()) {
            toast(`${f.label}은(는) 필수입니다.`);
            return false;
          }
        }
        Object.keys(vals).forEach((k) => (rec[k] = String(vals[k]).trim()));
        save();
        renderAll();
        toast("수정되었습니다.");
        return true;
      });
    }
  }

  /* ---------- 모달 ---------- */
  let modalOnSave = null;
  function openModal(title, fields, onSave) {
    $("#modalTitle").textContent = title;
    $("#modalBody").innerHTML = fields
      .map((f) => {
        if (f.type === "select") {
          const opts = f.options
            .map((o) => `<option value="${esc(o)}" ${o === f.value ? "selected" : ""}>${esc(o)}</option>`)
            .join("");
          return `<label>${esc(f.label)}<select data-field="${f.key}">${opts}</select></label>`;
        }
        const type = f.type === "date" ? "date" : "text";
        return `<label>${esc(f.label)}<input type="${type}" data-field="${f.key}" value="${esc(f.value)}" /></label>`;
      })
      .join("");
    modalOnSave = onSave;
    $("#modalBackdrop").hidden = false;
    const first = $("#modalBody [data-field]");
    if (first) first.focus();
  }

  function closeModal() {
    $("#modalBackdrop").hidden = true;
    modalOnSave = null;
  }

  function saveModal() {
    if (!modalOnSave) return closeModal();
    const vals = {};
    $$("#modalBody [data-field]").forEach((el) => (vals[el.getAttribute("data-field")] = el.value));
    const ok = modalOnSave(vals);
    if (ok !== false) closeModal();
  }

  /* ---------- 탭 ---------- */
  function setActiveTab(tab) {
    activeTab = tab;
    $$("#tabNav .tab").forEach((b) => b.classList.toggle("active", b.getAttribute("data-tab") === tab));
    $$(".tab-panel").forEach((p) => p.classList.toggle("active", p.getAttribute("data-panel") === tab));
  }

  /* ---------- 백업/복원 ---------- */
  function exportData() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `학생생활지도_백업_${today()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast("백업 파일을 저장했습니다.");
  }

  function importData(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        if (!data || !Array.isArray(data.students)) throw new Error("형식 오류");
        if (!confirm("현재 데이터를 백업 파일 내용으로 교체합니다. 계속할까요?")) return;
        data.students.forEach(ensureCollections);
        state = data;
        selectedId = null;
        save();
        renderAll();
        toast("복원되었습니다.");
      } catch (err) {
        toast("올바른 백업 파일이 아닙니다.");
      }
    };
    reader.readAsText(file);
  }

  /* ---------- 초기화 & 이벤트 바인딩 ---------- */
  function init() {
    // 오늘 날짜 기본값
    ["attDate", "subjDate", "behDate", "peerDate", "etcDate"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.value = today();
    });

    $("#btnAddStudent").addEventListener("click", addStudent);
    $("#newStudentName").addEventListener("keydown", (e) => e.key === "Enter" && addStudent());
    $("#newStudentNo").addEventListener("keydown", (e) => e.key === "Enter" && addStudent());
    $("#studentSearch").addEventListener("input", renderStudentList);

    $("#studentList").addEventListener("click", (e) => {
      const li = e.target.closest("li[data-id]");
      if (!li) return;
      selectedId = li.getAttribute("data-id");
      renderAll();
    });

    $("#tabNav").addEventListener("click", (e) => {
      const b = e.target.closest(".tab");
      if (b) setActiveTab(b.getAttribute("data-tab"));
    });

    $("#btnDeleteStudent").addEventListener("click", deleteStudent);
    $("#btnRenameStudent").addEventListener("click", renameStudent);

    // 테이블 수정/삭제 위임
    ["attTable", "subjTable", "behTable", "peerTable", "etcTable"].forEach((id) => {
      document.getElementById(id).addEventListener("click", handleTableClick);
    });

    bindRecordForms();

    // 모달
    $("#modalCancel").addEventListener("click", closeModal);
    $("#modalSave").addEventListener("click", saveModal);
    $("#modalBackdrop").addEventListener("click", (e) => {
      if (e.target === $("#modalBackdrop")) closeModal();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !$("#modalBackdrop").hidden) closeModal();
    });

    // 백업/복원
    $("#btnExport").addEventListener("click", exportData);
    $("#btnImport").addEventListener("click", () => $("#importFile").click());
    $("#importFile").addEventListener("change", (e) => {
      if (e.target.files[0]) importData(e.target.files[0]);
      e.target.value = "";
    });

    renderAll();
  }

  document.addEventListener("DOMContentLoaded", init);
})();

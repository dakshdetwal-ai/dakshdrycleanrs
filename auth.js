(() => {
  const supabase = window.dakshSupabase;
  const $ = (selector, root = document) => root.querySelector(selector);
  const showMessage = (element, message, isError = false) => {
    if (!element) return;
    element.textContent = message;
    element.style.color = isError ? "#b54747" : "#167d72";
  };
  const setBusy = (button, busy, label) => {
    if (!button) return;
    button.disabled = busy;
    button.textContent = busy ? "Please wait…" : label;
  };
  // Always send authentication emails back to the production website, never localhost.
  const PRODUCTION_ORIGIN = "https://dakshdrycleaners.detwal.in";
  const redirectTo = path => new URL(path, PRODUCTION_ORIGIN + "/").toString();

  async function currentSession() {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    return data.session;
  }

  const signupForm = $("#signupForm");
  if (signupForm) {
    const passwordInput = $('input[name="password"]', signupForm);
    const confirmInput = $('input[name="confirm_password"]', signupForm);
    const phoneInput = $('input[name="phone"]', signupForm);
    const signupButton = $('button[type="submit"]', signupForm);
    const message = $("#authMessage");
    const strengthText = $("#passwordStrengthText");
    const strengthBar = $("#passwordStrengthBar");
    const matchText = $("#passwordMatch");
    let signupInProgress = false;

    document.querySelectorAll("[data-password-toggle]").forEach(toggle => toggle.addEventListener("click", () => {
      const field = document.getElementById(toggle.dataset.passwordToggle);
      if (!field) return;
      const reveal = field.type === "password";
      field.type = reveal ? "text" : "password";
      toggle.textContent = reveal ? "Hide" : "Show";
      toggle.setAttribute("aria-label", reveal ? "Hide password" : "Show password");
      toggle.setAttribute("aria-pressed", String(reveal));
    }));

    function updatePasswordStrength() {
      const value = passwordInput?.value || "";
      let score = 0;
      if (value.length >= 8) score++;
      if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score++;
      if (/\d/.test(value)) score++;
      if (/[^A-Za-z0-9]/.test(value)) score++;
      const labels = ["Too short", "Weak", "Fair", "Good", "Strong"];
      if (strengthText) strengthText.textContent = value ? labels[score] : "Use 8+ characters with a mix of letters and numbers.";
      if (strengthBar) {
        strengthBar.style.width = (score * 25) + "%";
        strengthBar.dataset.level = String(score);
      }
    }
    function updatePasswordMatch() {
      if (!matchText || !confirmInput) return;
      if (!confirmInput.value) { matchText.textContent = ""; matchText.className = "field-hint"; return; }
      const matches = confirmInput.value === (passwordInput?.value || "");
      matchText.textContent = matches ? "Passwords match." : "Passwords do not match.";
      matchText.className = matches ? "field-hint is-valid" : "field-hint is-invalid";
    }
    passwordInput?.addEventListener("input", () => { updatePasswordStrength(); updatePasswordMatch(); });
    confirmInput?.addEventListener("input", updatePasswordMatch);
    updatePasswordStrength();

    signupForm.querySelectorAll("input").forEach(input => input.addEventListener("input", () => {
      input.removeAttribute("aria-invalid");
      if (message) { message.textContent = ""; message.classList.remove("is-error"); }
    }));

    signupForm.addEventListener("submit", async event => {
      event.preventDefault();
      if (signupInProgress) return;
      const form = new FormData(signupForm);
      const fullName = String(form.get("full_name") || "").trim();
      const rawPhone = String(form.get("phone") || "").trim();
      const phoneDigits = rawPhone.replace(/\D/g, "");
      const phone = phoneDigits.length === 12 && phoneDigits.startsWith("91") ? phoneDigits.slice(2) : phoneDigits;
      const email = String(form.get("email") || "").trim().toLowerCase();
      const password = String(form.get("password") || "");
      const confirm = String(form.get("confirm_password") || "");
      if (!fullName) { showMessage(message, "Please enter your full name.", true); return; }
      if (!/^[6-9]\d{9}$/.test(phone)) {
        phoneInput?.setAttribute("aria-invalid", "true");
        showMessage(message, "Enter a valid 10-digit Indian mobile number starting with 6, 7, 8 or 9.", true);
        phoneInput?.focus(); return;
      }
      if (password.length < 8) { showMessage(message, "Use a password with at least 8 characters.", true); passwordInput?.focus(); return; }
      if (password !== confirm) {
        confirmInput?.setAttribute("aria-invalid", "true");
        showMessage(message, "Your passwords don't match. Please check both fields.", true);
        confirmInput?.focus(); return;
      }
      if (!form.get("terms")) { showMessage(message, "Please accept the account terms to continue.", true); return; }

      signupInProgress = true;
      signupButton?.classList.add("is-loading");
      if (signupButton) {
        signupButton.disabled = true;
        signupButton.querySelector(".signup-button-label").textContent = "Creating account…";
      }
      showMessage(message, "Creating your customer account…");
      try {
        const { data, error } = await supabase.auth.signUp({
          email, password,
          options: {
            data: { full_name: fullName, phone },
            emailRedirectTo: redirectTo("login.html?verified=1")
          }
        });
        if (error) throw error;
        if (data.session) {
          signupForm.hidden = true;
          document.querySelector(".signup-card .auth-subtitle")?.setAttribute("hidden", "");
          document.querySelector(".signup-card .auth-switch")?.setAttribute("hidden", "");
          document.querySelector(".signup-card .auth-foot")?.setAttribute("hidden", "");
          const welcomePanel = $("#signupWelcome");
          if (welcomePanel) welcomePanel.hidden = false;
          return;
        }
        if (data.user?.identities?.length === 0) {
          throw new Error("An account with this email may already exist. Try signing in or resetting your password.");
        }
        signupForm.hidden = true;
        document.querySelector(".signup-card .auth-subtitle")?.setAttribute("hidden", "");
        document.querySelector(".signup-card .auth-switch")?.setAttribute("hidden", "");
        document.querySelector(".signup-card .auth-foot")?.setAttribute("hidden", "");
        const verifyPanel = $("#signupVerify");
        const emailLabel = $("#verificationEmail");
        if (emailLabel) emailLabel.textContent = email;
        if (verifyPanel) verifyPanel.hidden = false;
        signupForm.reset();
        updatePasswordStrength();
        updatePasswordMatch();
      } catch (error) {
        const raw = String(error?.message || "").toLowerCase();
        const friendly = raw.includes("already registered") || raw.includes("user already exists")
          ? "An account with this email may already exist. Try signing in or resetting your password."
          : raw.includes("password") && raw.includes("weak")
            ? "Please choose a stronger password."
            : "We couldn't create your account right now. Please check your details and try again.";
        showMessage(message, friendly, true);
        message?.classList.add("is-error");
      } finally {
        signupInProgress = false;
        signupButton?.classList.remove("is-loading");
        if (signupButton) {
          signupButton.disabled = false;
          signupButton.querySelector(".signup-button-label").textContent = "Create account";
        }
      }
    });
  }

  const resendVerificationButton = $("#resendVerification");
  if (resendVerificationButton) {
    const resendMessage = $("#resendMessage");
    const verificationEmail = $("#verificationEmail");
    let resendTimer = null;
    let resendSeconds = 0;
    function startResendCooldown(seconds = 30) {
      resendSeconds = seconds;
      resendVerificationButton.disabled = true;
      resendVerificationButton.textContent = `Resend available in ${resendSeconds}s`;
      if (resendTimer) clearInterval(resendTimer);
      resendTimer = setInterval(() => {
        resendSeconds -= 1;
        if (resendSeconds <= 0) {
          clearInterval(resendTimer);
          resendTimer = null;
          resendVerificationButton.disabled = false;
          resendVerificationButton.textContent = "Resend verification";
        } else {
          resendVerificationButton.textContent = `Resend available in ${resendSeconds}s`;
        }
      }, 1000);
    }
    resendVerificationButton.addEventListener("click", async () => {
      const email = verificationEmail?.textContent?.trim();
      if (!email || resendVerificationButton.disabled) return;
      resendVerificationButton.disabled = true;
      resendVerificationButton.textContent = "Sending…";
      if (resendMessage) resendMessage.textContent = "";
      try {
        const { error } = await supabase.auth.resend({ type: "signup", email });
        if (error) throw error;
        if (resendMessage) resendMessage.textContent = "A new verification email has been sent. Please check your inbox.";
        startResendCooldown(30);
      } catch (error) {
        const raw = String(error?.message || "").toLowerCase();
        if (resendMessage) resendMessage.textContent = raw.includes("rate") || raw.includes("limit")
          ? "Please wait a little before requesting another email."
          : "We couldn't resend the email right now. Please try again shortly.";
        startResendCooldown(30);
      }
    });
  }

  const loginForm = $("#loginForm");
  if (loginForm) {
    const params = new URLSearchParams(window.location.search);
    const emailInput = $('input[name="email"]', loginForm);
    const passwordInput = $('input[name="password"]', loginForm);
    const rememberEmail = $("#rememberEmail");
    const authMessage = $("#authMessage");
    const loginButton = $('button[type="submit"]', loginForm);
    const savedEmail = localStorage.getItem("dakshRememberedEmail") || "";
    if (savedEmail && emailInput) {
      emailInput.value = savedEmail;
      if (rememberEmail) rememberEmail.checked = true;
    }
    if (params.get("verified") === "1") showMessage(authMessage, "Email confirmed. You can now sign in.");
    loginForm.querySelectorAll("input").forEach(input => input.addEventListener("input", () => {
      input.removeAttribute("aria-invalid");
      if (authMessage) { authMessage.textContent = ""; authMessage.classList.remove("is-error"); }
    }));
    document.querySelectorAll("[data-password-toggle]").forEach(toggle => toggle.addEventListener("click", () => {
      const field = document.getElementById(toggle.dataset.passwordToggle);
      if (!field) return;
      const reveal = field.type === "password";
      field.type = reveal ? "text" : "password";
      toggle.textContent = reveal ? "Hide" : "Show";
      toggle.setAttribute("aria-label", reveal ? "Hide password" : "Show password");
      toggle.setAttribute("aria-pressed", String(reveal));
    }));
    loginForm.addEventListener("submit", async event => {
      event.preventDefault();
      const email = String(emailInput?.value || "").trim().toLowerCase();
      const password = String(passwordInput?.value || "");
      if (!email || !emailInput.checkValidity()) {
        emailInput?.setAttribute("aria-invalid", "true");
        showMessage(authMessage, "Enter a valid email address.", true);
        authMessage?.classList.add("is-error");
        emailInput?.focus();
        return;
      }
      if (!password || password.length < 8) {
        passwordInput?.setAttribute("aria-invalid", "true");
        showMessage(authMessage, "Enter your password (at least 8 characters).", true);
        authMessage?.classList.add("is-error");
        passwordInput?.focus();
        return;
      }
      if (rememberEmail?.checked) localStorage.setItem("dakshRememberedEmail", email);
      else localStorage.removeItem("dakshRememberedEmail");
      loginButton?.classList.add("is-loading");
      if (loginButton) {
        loginButton.disabled = true;
        loginButton.querySelector(".button-label").textContent = "Signing in…";
      }
      showMessage(authMessage, "Checking your account…");
      try {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        window.location.href = "dashboard.html";
      } catch (error) {
        const raw = String(error?.message || "").toLowerCase();
        const message = raw.includes("invalid login credentials") || raw.includes("invalid credentials")
          ? "Email or password is incorrect. Please check your details and try again."
          : raw.includes("email not confirmed")
            ? "Please confirm your email address before signing in."
            : "We couldn't sign you in right now. Please try again.";
        showMessage(authMessage, message, true);
        authMessage?.classList.add("is-error");
      } finally {
        loginButton?.classList.remove("is-loading");
        if (loginButton) {
          loginButton.disabled = false;
          loginButton.querySelector(".button-label").textContent = "Sign in";
        }
      }
    });
  }

  const forgotForm = $("#forgotForm");
  if (forgotForm) forgotForm.addEventListener("submit", async event => {
    event.preventDefault();
    const email = String(new FormData(forgotForm).get("email") || "").trim().toLowerCase();
    const button = $('button[type="submit"]', forgotForm);
    setBusy(button, true, "Send reset link →");
    showMessage($("#authMessage"), "Sending password reset email…");
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: redirectTo("reset-password.html") });
      if (error) throw error;
      forgotForm.hidden = true;
      const confirmation = $("#forgotConfirmation");
      if (confirmation) confirmation.hidden = false;
      document.querySelector(".auth-card h2")?.setAttribute("hidden", "");
      document.querySelector(".auth-card .auth-subtitle")?.setAttribute("hidden", "");
      document.querySelector(".auth-card .auth-switch")?.setAttribute("hidden", "");
    } catch (error) {
      showMessage($("#authMessage"), error.message || "Could not send the reset email.", true);
    } finally { setBusy(button, false, "Send reset link →"); }
  });

  const resetForm = $("#resetForm");
  if (resetForm) {
    let recoveryReady = false;
    supabase.auth.onAuthStateChange(event => {
      if (event === "PASSWORD_RECOVERY") {
        recoveryReady = true;
        showMessage($("#authMessage"), "Recovery link verified. Choose your new password.");
      }
    });
    currentSession().then(session => {
      if (session) recoveryReady = true;
    }).catch(() => {});
    resetForm.addEventListener("submit", async event => {
      event.preventDefault();
      const form = new FormData(resetForm);
      const password = String(form.get("password") || "");
      const confirm = String(form.get("confirm_password") || "");
      if (password.length < 8) return showMessage($("#authMessage"), "Use at least 8 characters.", true);
      if (password !== confirm) return showMessage($("#authMessage"), "The passwords do not match.", true);
      const button = $('button[type="submit"]', resetForm);
      setBusy(button, true, "Update password →");
      try {
        if (!recoveryReady && !(await currentSession())) throw new Error("This reset link is invalid or expired. Request a new one.");
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        showMessage($("#authMessage"), "Password updated successfully. You can now sign in.");
        resetForm.reset();
        setTimeout(() => { window.location.href = "login.html"; }, 1400);
      } catch (error) {
        showMessage($("#authMessage"), error.message || "Could not update password.", true);
      } finally { setBusy(button, false, "Update password →"); }
    });
  }

  const dashboard = $("#ordersList");
  if (dashboard) initDashboard().catch(error => {
    console.error(error);
    window.location.href = "login.html";
  });

  async function initDashboard() {
    const session = await currentSession();
    if (!session) { window.location.href = "login.html"; return; }
    const user = session.user;
    const profileResult = await supabase.from("profiles").select("full_name, phone").eq("id", user.id).single();
    if (profileResult.error) throw profileResult.error;
    const profile = profileResult.data;
    const customerName = profile.full_name || user.email || "Customer";
    $("#welcomeName").textContent = customerName;
    const profileName = $("#profileName");
    const profileDropdownName = $("#profileDropdownName");
    const profileAvatar = $("#profileAvatar");
    if (profileName) profileName.textContent = customerName;
    if (profileDropdownName) profileDropdownName.textContent = customerName;
    if (profileAvatar) profileAvatar.textContent = (customerName.trim().charAt(0) || "C").toUpperCase();
    const profileMenuButton = $("#profileMenuButton");
    const profileDropdown = $("#profileDropdown");
    const profileMenu = $("#profileMenu");
    const closeProfileMenu = () => {
      if (profileDropdown) profileDropdown.hidden = true;
      profileMenuButton?.setAttribute("aria-expanded", "false");
    };
    profileMenuButton?.addEventListener("click", () => {
      const willOpen = profileDropdown?.hidden ?? false;
      if (profileDropdown) profileDropdown.hidden = !willOpen;
      profileMenuButton.setAttribute("aria-expanded", String(willOpen));
    });
    document.addEventListener("click", event => {
      if (profileMenu && !profileMenu.contains(event.target)) closeProfileMenu();
    });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape") closeProfileMenu();
    });
    $("#profileForm [name=full_name]").value = profile.full_name || "";
    $("#profileForm [name=phone]").value = profile.phone || "";
    $("#profileEmail").value = user.email || "";
    await Promise.all([loadOrders(user.id), loadTickets(user.id)]);

    $("#logoutButton").addEventListener("click", async () => {
      const { error } = await supabase.auth.signOut();
      if (!error) window.location.href = "login.html";
    });

    $("#profileForm").addEventListener("submit", async event => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const updates = {
        full_name: String(form.get("full_name") || "").trim(),
        phone: String(form.get("phone") || "").trim()
      };
      const { error } = await supabase.from("profiles").update(updates).eq("id", user.id);
      showMessage($("#profileMessage"), error ? error.message : "Profile saved.");
      if (!error) {
        $("#welcomeName").textContent = updates.full_name;
        if ($("#profileName")) $("#profileName").textContent = updates.full_name || "Customer";
        if ($("#profileDropdownName")) $("#profileDropdownName").textContent = updates.full_name || "Customer";
        if ($("#profileAvatar")) $("#profileAvatar").textContent = (updates.full_name.trim().charAt(0) || "C").toUpperCase();
      }
    });

    const customerOrderForm = $("#customerOrderForm");
    const garmentRows = $("#garmentRows");
    const garmentPricing = {
      "Shirt / T-shirt / regular trouser": {"Ironing":7.5,"Wash + Iron":20,"Dry Cleaning":50},
      "Hoodie / Sweater": {"Ironing":10,"Wash + Iron":60,"Dry Cleaning":100},
      "Jacket / Blazer": {"Ironing":10,"Wash + Iron":null,"Dry Cleaning":100},
      "Coat": {"Ironing":10,"Wash + Iron":null,"Dry Cleaning":100},
      "Waistcoat": {"Ironing":10,"Wash + Iron":null,"Dry Cleaning":50},
      "Track pants": {"Ironing":10,"Wash + Iron":20,"Dry Cleaning":50},
      "Kurti / Leggings / Salwar / Dupatta / Top / Skirt": {"Ironing":7.5,"Wash + Iron":20,"Dry Cleaning":50},
      "Blouse": {"Ironing":5,"Wash + Iron":20,"Dry Cleaning":50},
      "Saree": {"Ironing":20,"Wash + Iron":null,"Dry Cleaning":100},
      "Lehenga": {"Ironing":20,"Wash + Iron":"inspection","Dry Cleaning":200},
      "Gown": {"Ironing":30,"Wash + Iron":"inspection","Dry Cleaning":200},
      "Suit (2-piece)": {"Ironing":15,"Wash + Iron":20,"Dry Cleaning":50},
      "Anarkali suit + dupatta": {"Ironing":20,"Wash + Iron":"quote","Dry Cleaning":150},
      "Women's jacket": {"Ironing":10,"Wash + Iron":"quote","Dry Cleaning":100},
      "Single bedsheet": {"Ironing":20,"Wash + Iron":40,"Dry Cleaning":100},
      "Double bedsheet": {"Ironing":20,"Wash + Iron":50,"Dry Cleaning":100},
      "Pillow cover": {"Ironing":5,"Wash + Iron":15,"Dry Cleaning":30},
      "Curtain": {"Ironing":50,"Wash + Iron":null,"Dry Cleaning":100},
      "Towel": {"Ironing":10,"Wash + Iron":20,"Dry Cleaning":50},
      "Single blanket / quilt": {"Ironing":null,"Wash + Iron":null,"Dry Cleaning":250},
      "Double blanket / quilt": {"Ironing":null,"Wash + Iron":null,"Dry Cleaning":300}
    };
    function refreshGarmentEstimate() {
      let total = 0, priced = false, quote = false, unavailable = false;
      garmentRows.querySelectorAll("[data-garment-row]").forEach(row => {
        const garment = $("[data-garment]", row).value;
        const service = $("[data-service]", row).value;
        const quantity = Number($("[data-quantity]", row).value);
        const line = $("[data-line-price]", row);
        const price = garmentPricing[garment]?.[service];
        if (!garment || !service || !Number.isInteger(quantity) || quantity < 1) line.textContent = "Choose a garment, service and quantity.";
        else if (price === null) { line.textContent = "This service is unavailable for this garment."; unavailable = true; }
        else if (price === "inspection" || price === "quote" || price === undefined || service === "Need advice" || garment === "Other / need advice") {
          line.textContent = price === "inspection" ? "Price confirmed after garment inspection." : "Price to be confirmed by our team."; quote = true;
        } else {
          const amount = price * quantity; total += amount; priced = true;
          line.textContent = "₹" + Number(price).toFixed(price % 1 ? 2 : 0) + " × " + quantity + " = ₹" + Number(amount).toFixed(amount % 1 ? 2 : 0);
        }
      });
      $("#estimatedBill").textContent = priced ? "₹" + Number(total).toFixed(total % 1 ? 2 : 0) : "To be confirmed";
      const notes = [];
      if (quote) notes.push("Items needing inspection or a quote are excluded from this estimate.");
      if (unavailable) notes.push("Unavailable selections cannot be submitted.");
      if (priced && !quote) notes.push("Listed-rate estimate; final price is confirmed by the shop.");
      if (!priced && !quote && !unavailable) notes.push("Add garments to calculate available prices.");
      $("#estimateNote").textContent = notes.join(" ");
    }
    function updateRemoveButtons() {
      const rows = [...garmentRows.querySelectorAll("[data-garment-row]")];
      rows.forEach(row => { $("[data-remove-garment]", row).disabled = rows.length === 1; });
    }
    $("#addGarmentRow").addEventListener("click", () => {
      const clone = garmentRows.querySelector("[data-garment-row]").cloneNode(true);
      clone.querySelectorAll("select").forEach(select => { select.selectedIndex = 0; });
      $("[data-quantity]", clone).value = "1";
      $("[data-remove-garment]", clone).disabled = false;
      garmentRows.append(clone); updateRemoveButtons(); refreshGarmentEstimate();
    });
    garmentRows.addEventListener("change", refreshGarmentEstimate);
    garmentRows.addEventListener("input", refreshGarmentEstimate);
    garmentRows.addEventListener("click", event => {
      const remove = event.target.closest("[data-remove-garment]");
      if (!remove || garmentRows.querySelectorAll("[data-garment-row]").length <= 1) return;
      remove.closest("[data-garment-row]").remove(); updateRemoveButtons(); refreshGarmentEstimate();
    });
    updateRemoveButtons(); refreshGarmentEstimate();

    customerOrderForm.addEventListener("submit", async event => {
      event.preventDefault();
      const items = [];
      let totalQuantity = 0;
      for (const row of garmentRows.querySelectorAll("[data-garment-row]")) {
        const garment = $("[data-garment]", row).value;
        const service = $("[data-service]", row).value;
        const quantity = Number($("[data-quantity]", row).value);
        if (!garment || !service || !Number.isInteger(quantity) || quantity < 1) {
          showMessage($("#orderMessage"), "Complete every garment, service and quantity entry.", true); return;
        }
        if (garmentPricing[garment]?.[service] === null) {
          showMessage($("#orderMessage"), service + " is unavailable for " + garment + ".", true); return;
        }
        items.push({garment,service,quantity}); totalQuantity += quantity;
      }
      const form = new FormData(customerOrderForm);
      const services = [...new Set(items.map(item => item.service))];
      const row = {
        user_id:user.id,
        item_description:items.map(item => item.quantity + " × " + item.garment + " — " + item.service).join("; "),
        service:services.length === 1 ? services[0] : "Multiple services",
        quantity:totalQuantity,
        pickup_date:form.get("pickup_date") || null,
        address:String(form.get("address") || "").trim(),
        notes:String(form.get("notes") || "").trim()
      };
      const button = $('button[type="submit"]', customerOrderForm);
      setBusy(button,true,"Submit My Order →");
      const {error} = await supabase.from("orders").insert(row);
      showMessage($("#orderMessage"),error ? error.message : "Your order request has been submitted. You can track it in My Orders.",!!error);
      if (!error) {
        customerOrderForm.reset();
        [...garmentRows.querySelectorAll("[data-garment-row]")].slice(1).forEach(extra => extra.remove());
        updateRemoveButtons(); refreshGarmentEstimate(); await loadOrders(user.id);
      }
      setBusy(button,false,"Submit My Order →");
    });

    $("#supportForm").addEventListener("submit", async event => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const row = { user_id: user.id, subject: String(form.get("subject") || "").trim(), message: String(form.get("message") || "").trim() };
      const button = $('button[type="submit"]', event.currentTarget);
      setBusy(button, true, "Send message →");
      const { error } = await supabase.from("support_tickets").insert(row);
      showMessage($("#supportMessage"), error ? error.message : "Support request sent.", !!error);
      if (!error) { event.currentTarget.reset(); await loadTickets(user.id); }
      setBusy(button, false, "Send message →");
    });
  }

  async function loadOrders(userId) {
    const container = $("#ordersList");
    const { data, error } = await supabase.from("orders")
      .select("id,item_description,service,quantity,pickup_date,status,created_at,address,notes")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(30);
    if (error) throw error;

    const totalOrders = data.length;
    const completedOrders = data.filter(order => String(order.status || "").trim().toLowerCase() === "completed").length;
    const pendingOrders = data.filter(order => {
      const status = String(order.status || "").trim().toLowerCase();
      return ["pending", "processing", "confirmed", "in progress"].includes(status);
    }).length;
    const totalNode = $("#statTotalOrders");
    const pendingNode = $("#statPendingOrders");
    const completedNode = $("#statCompletedOrders");
    if (totalNode) totalNode.textContent = String(totalOrders).padStart(2, "0");
    if (pendingNode) pendingNode.textContent = String(pendingOrders).padStart(2, "0");
    if (completedNode) completedNode.textContent = String(completedOrders).padStart(2, "0");
    // Prices are not stored on the current orders table; never estimate customer spending.
    const spendingNode = $("#statTotalSpending");
    if (spendingNode) spendingNode.textContent = "—";

    if (!data.length) {
      container.innerHTML = `
        <div class="orders-empty">
          <svg class="orders-empty-art" viewBox="0 0 140 112" role="img" aria-label="Laundry basket illustration">
            <path d="M25 42h90l-9 55H34z" fill="#e6f8fa" stroke="#1599aa" stroke-width="2.5" stroke-linejoin="round"/>
            <path d="M20 42h100M39 53l5 35m19-35 2 35m20-35-2 35m20-35-5 35" fill="none" stroke="#1599aa" stroke-width="2.5" stroke-linecap="round"/>
            <path d="M45 39c-8-12 7-20 16-9 5-16 25-14 25 1 12-8 25 3 18 12" fill="#35d4e5" stroke="#1599aa" stroke-width="2"/>
            <path d="M53 28c-2-8 3-13 10-15m20 8c5-7 12-7 17-4" fill="none" stroke="#1599aa" stroke-width="2" stroke-linecap="round"/>
            <path d="M17 101h106" stroke="#d5e7eb" stroke-width="3" stroke-linecap="round"/>
          </svg>
          <h3>No orders yet!</h3>
          <p>Your garment care journey starts here. Place your first pickup request and we'll take it from there.</p>
          <a href="#newOrder">Place Your First Order <span aria-hidden="true">&nbsp;→</span></a>
        </div>`;
      return;
    }

    const fragment = document.createDocumentFragment();
    data.forEach(order => {
      const card = document.createElement("article");
      card.className = "order-card";

      const top = document.createElement("div");
      top.className = "order-card-top";
      const headingWrap = document.createElement("div");
      const reference = document.createElement("div");
      reference.className = "order-reference";
      reference.textContent = "ORDER #" + String(order.id || "").replace(/-/g, "").slice(0, 8).toUpperCase();
      const title = document.createElement("h3");
      title.textContent = order.item_description || "Laundry order";
      headingWrap.append(reference, title);

      const status = document.createElement("span");
      status.className = "status-pill";
      status.textContent = order.status || "Pending";
      top.append(headingWrap, status);

      const meta = document.createElement("div");
      meta.className = "order-meta";
      const submitted = order.created_at ? new Date(order.created_at).toLocaleDateString("en-IN", {day:"numeric",month:"short",year:"numeric"}) : "Date unavailable";
      [submitted, order.service || "Service not specified", String(order.quantity || 0) + " piece(s)"].forEach(value => {
        const item = document.createElement("span");
        item.textContent = value;
        meta.append(item);
      });
      if (order.pickup_date) {
        const pickup = document.createElement("span");
        pickup.textContent = "Pickup: " + new Date(order.pickup_date + "T00:00:00").toLocaleDateString("en-IN", {day:"numeric",month:"short",year:"numeric"});
        meta.append(pickup);
      }

      const bottom = document.createElement("div");
      bottom.className = "order-card-bottom";
      const price = document.createElement("span");
      price.className = "order-price";
      price.textContent = "Price: To be confirmed";
      bottom.append(price);

      const details = document.createElement("details");
      details.className = "order-details";
      const summary = document.createElement("summary");
      summary.textContent = "View details";
      details.append(summary);
      [["Service", order.service], ["Garments", order.item_description], ["Quantity", order.quantity], ["Pickup address", order.address], ["Notes", order.notes]].forEach(([label, value]) => {
        if (value === null || value === undefined || String(value).trim() === "") return;
        const line = document.createElement("p");
        const strong = document.createElement("strong");
        strong.textContent = label + ": ";
        line.append(strong, document.createTextNode(String(value)));
        details.append(line);
      });

      card.append(top, meta, bottom, details);
      fragment.append(card);
    });
    container.replaceChildren(fragment);
  }


  async function loadTickets(userId) {
    const container = $("#ticketsList");
    const { data, error } = await supabase.from("support_tickets").select("subject,status,created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(20);
    if (error) throw error;
    if (!data.length) { container.innerHTML = '<div class="empty-state">No support requests yet.</div>'; return; }
    container.replaceChildren(...data.map(ticket => {
      const card = document.createElement("article"); card.className = "dash-item";
      const title = document.createElement("strong"); title.textContent = ticket.subject;
      const status = document.createElement("small"); status.textContent = ticket.status + " · " + new Date(ticket.created_at).toLocaleDateString();
      card.append(title, status); return card;
    }));
  }
})();

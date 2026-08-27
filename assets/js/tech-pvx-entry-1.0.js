    /* TECH-PVX-1.0 — tech-specific payoff and renter continuity */
    (function () {
      'use strict';
      var CONTRACT = window.TechPVXContract;
      if (!CONTRACT) return;

      function byText(fragment) {
        var needle = fragment.toLowerCase();
        return Array.prototype.find.call(document.querySelectorAll('section,article,div,form'), function (el) {
          var text = (el.textContent || '').trim().toLowerCase();
          return text.indexOf(needle) !== -1 && text.length < 1800;
        });
      }

      function nearestPanel(el) {
        if (!el) return null;
        return el.closest('section,article,[class*="panel"],[class*="card"],[data-pvx-entry],form') || el;
      }

      function findOwnerBase() {
        var nodes = document.querySelectorAll('a[href],button,[data-href]');
        for (var i=0;i<nodes.length;i++) {
          var text=(nodes[i].textContent||'').toLowerCase();
          if (text.indexOf('show my home snapshot')!==-1 || text.indexOf('home snapshot')!==-1) {
            return nodes[i].getAttribute('href') || nodes[i].getAttribute('data-href') || 'https://review.408farmers.com/pvx/start/';
          }
        }
        return 'https://review.408farmers.com/pvx/start/';
      }

      function findContactBase() {
        var nodes = document.querySelectorAll('a[href]');
        for (var i=0;i<nodes.length;i++) {
          var href=nodes[i].getAttribute('href')||'';
          var text=(nodes[i].textContent||'').toLowerCase();
          if (href.indexOf('/contact')!==-1 || text.indexOf('ask dylan')!==-1) return href || '/contact/';
        }
        return '/contact/';
      }

      function hideLegacyTarget() {
        var target = byText('See what may be worth reviewing around the home you own') || byText('Yes — show my home Snapshot');
        target = nearestPanel(target);
        if (target) {
          target.hidden = true;
          target.setAttribute('data-tech-pvx-replaced','true');
        }
        return target;
      }

      function insertPoint(legacy) {
        if (legacy && legacy.parentNode) return {parent: legacy.parentNode, before: legacy};
        var oldForm = document.querySelector('form');
        if (oldForm && oldForm.parentNode) return {parent: oldForm.parentNode, before: oldForm};
        var main = document.querySelector('main') || document.body;
        return {parent: main, before: null};
      }

      function storeContext(context) {
        try {
          sessionStorage.setItem('tech_pvx_1_0_context', JSON.stringify(context));
          sessionStorage.setItem('professional_program', 'technology');
          if (context.professional_role) sessionStorage.setItem('professional_role', context.professional_role);
        } catch (e) {}
      }

      function appendContextToForms(context) {
        document.querySelectorAll('form').forEach(function (form) {
          Object.keys(context).forEach(function (key) {
            var input = form.querySelector('input[name="'+key+'"]');
            if (!input) { input=document.createElement('input'); input.type='hidden'; input.name=key; form.appendChild(input); }
            input.value=context[key];
          });
        });
      }

      function init() {
        if (!/\/tech\/?$/i.test(location.pathname)) return;
        if (document.querySelector('[data-tech-pvx-entry="1.0"]')) return;
        var ownerBase=findOwnerBase();
        var contactBase=findContactBase();
        var legacy=hideLegacyTarget();
        var slot=insertPoint(legacy);
        var section=document.createElement('section');
        section.className='tech-pvx-entry';
        section.setAttribute('data-tech-pvx-entry','1.0');
        section.setAttribute('aria-labelledby','tech-pvx-title');
        section.innerHTML=`
          <div class="tech-pvx-card">
            <p class="tech-pvx-eyebrow">CoverageFit · personally reviewed by Dylan</p>
            <h2 id="tech-pvx-title">Let’s see what may apply to you.</h2>
            <p class="tech-pvx-intro">Keep your technology background connected to a useful coverage review. Your role is context for Dylan—not a determination that you qualify for a discount.</p>
            <span class="tech-pvx-role-label" id="tech-role-label">First, what best describes your work?</span>
            <div class="tech-pvx-roles" role="group" aria-labelledby="tech-role-label">
              <button class="tech-pvx-role" type="button" data-tech-role="software_engineering" aria-pressed="false">Software / Engineering</button>
<button class="tech-pvx-role" type="button" data-tech-role="it_cybersecurity" aria-pressed="false">IT / Cybersecurity</button>
<button class="tech-pvx-role" type="button" data-tech-role="data_analytics" aria-pressed="false">Data / Analytics</button>
<button class="tech-pvx-role" type="button" data-tech-role="product_program" aria-pressed="false">Product / Program</button>
<button class="tech-pvx-role" type="button" data-tech-role="design_ux" aria-pressed="false">Design / UX</button>
<button class="tech-pvx-role" type="button" data-tech-role="tech_operations_support" aria-pressed="false">Tech Operations / Support</button>
<button class="tech-pvx-role" type="button" data-tech-role="other_tech" aria-pressed="false">Other Tech</button>
            </div>
            <p class="tech-pvx-note">Any professional program, documentation requirement, eligibility, or discount must be verified by a licensed producer and is subject to underwriting, availability, and policy terms.</p>
            <div class="tech-pvx-paths" aria-label="Choose your review path">
              <a class="tech-pvx-path" data-tech-path="owner" aria-disabled="true" href="#">I own a home<span>Show my personalized home Snapshot</span></a>
              <a class="tech-pvx-path secondary" data-tech-path="renter" aria-disabled="true" href="#">I rent<span>Show my auto + renters review first</span></a>
              <button class="tech-pvx-path program" data-tech-path="program" aria-disabled="true" type="button">I mainly want to check the tech program<span>See what Dylan can verify before sharing contact details</span></button>
              <a class="tech-pvx-path secondary" data-tech-path="ask" aria-disabled="true" href="#">Ask Dylan instead<span>Start a direct, no-obligation conversation</span></a>
            </div>
            <p class="tech-pvx-status" role="status" aria-live="polite"></p>
            <div class="tech-pvx-program-panel" hidden>
              <h3>What Dylan can verify</h3>
              <p>Whether your occupation, education, professional background, or qualifying group fits an available program; what documentation may be needed; and whether a Farmers comparison is worthwhile.</p>
              <p><strong>Your selected role is only customer-supplied context. It is not an eligibility decision.</strong></p>
              <a data-tech-program-contact href="#">Ask Dylan to verify my context →</a>
            </div>
          </div>`;
        slot.parent.insertBefore(section, slot.before);

        var selected='';
        try { selected=CONTRACT.normalizeRole(sessionStorage.getItem('professional_role')); } catch(e){}
        var status=section.querySelector('.tech-pvx-status');
        var paths=section.querySelectorAll('[data-tech-path]');

        function refresh() {
          section.querySelectorAll('[data-tech-role]').forEach(function(btn){btn.setAttribute('aria-pressed', btn.getAttribute('data-tech-role')===selected?'true':'false');});
          paths.forEach(function(el){el.setAttribute('aria-disabled', selected?'false':'true');});
          status.textContent=selected?'':'Choose the closest role to continue.';
          if (!selected) return;
          var ownerCtx=CONTRACT.techContext(selected,'owner','home_snapshot');
          var renterCtx=CONTRACT.techContext(selected,'renter','renter_snapshot');
          var programCtx=CONTRACT.techContext(selected,'','professional_program_check');
          var ownerUrl=CONTRACT.buildContinuationUrl(ownerBase,location.href,ownerCtx);
          var renterUrl=CONTRACT.buildContinuationUrl(ownerBase,location.href,renterCtx);
          var askUrl=CONTRACT.buildContinuationUrl(contactBase,location.href,Object.assign({intent:'tech_program'},programCtx));
          section.querySelector('[data-tech-path="owner"]').href=ownerUrl.href;
          section.querySelector('[data-tech-path="renter"]').href=renterUrl.href;
          section.querySelector('[data-tech-path="ask"]').href=askUrl.href;
          section.querySelector('[data-tech-program-contact]').href=askUrl.href;
          storeContext(programCtx);
          appendContextToForms(programCtx);
        }

        section.addEventListener('click',function(event){
          var roleBtn=event.target.closest('[data-tech-role]');
          if(roleBtn){selected=CONTRACT.normalizeRole(roleBtn.getAttribute('data-tech-role'));refresh();return;}
          var path=event.target.closest('[data-tech-path]');
          if(!path)return;
          if(!selected){event.preventDefault();status.textContent='Choose the closest role before continuing.';section.querySelector('[data-tech-role]').focus();return;}
          if(path.getAttribute('data-tech-path')==='program'){
            event.preventDefault();
            var panel=section.querySelector('.tech-pvx-program-panel');
            panel.hidden=!panel.hidden;
            if(!panel.hidden)panel.querySelector('h3').focus?.();
          }
        });
        refresh();
      }

      if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
    })();

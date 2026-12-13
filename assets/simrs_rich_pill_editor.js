/**
 * SimrsRichPillEditor - Reusable Global Component
 * Text Editor with Mentions/Autocomplete and Block Pills capabilities.
 */
class SimrsRichPillEditor {
    constructor(elementId, options) {
        this.container = document.getElementById(elementId);
        if (!this.container) {
            console.error('SimrsRichPillEditor: Element ' + elementId + ' not found.');
            return;
        }

        this.options = Object.assign({
            inputName: elementId + '_input',
            placeholder: 'Ketik sesuatu atau pilih dari opsi...',
            dataSource: [], // Array of {id, text, is_group_header?, is_sub_header?, indented?, is_ai_suggestion?, raw_html?, is_custom?}
            pillColorClass: 'bg-aqua', // AdminLTE color class
            appendComma: false,
            onChanged: null,
            onCustomPill: null
        }, options);

        this.isReadOnly = false;
        this.init();
    }

    init() {
        this.container.innerHTML = '';
        this.container.style.position = 'relative';

        this.editor = document.createElement('div');
        this.editor.className = 'form-control simrs-rich-pill-editor';
        this.editor.contentEditable = 'true';
        this.editor.style.height = 'auto';
        this.editor.style.minHeight = '100px';
        this.editor.style.cursor = 'text';
        this.editor.style.padding = '8px';
        this.editor.style.border = '1px solid #d2d6de';
        this.editor.style.borderRadius = '0';
        this.editor.setAttribute('data-placeholder', this.options.placeholder);

        if (!document.getElementById('simrs-rich-pill-styles')) {
            const style = document.createElement('style');
            style.id = 'simrs-rich-pill-styles';
            style.innerHTML = `
                .simrs-rich-pill-editor:empty:before {
                    content: attr(data-placeholder);
                    color: #999;
                    pointer-events: none;
                    display: block;
                }
                .simrs-rich-pill-editor {
                    overflow-y: auto;
                    line-height: 2.0;
                }
                .simrs-rich-pill-editor:focus {
                    border-color: #3c8dbc;
                    box-shadow: none;
                    outline: 0;
                }
                .mpp-tag-pill {
                    display: inline-block;
                    margin: 2px 4px;
                    padding: 2px 8px;
                    font-size: 13px;
                    border-radius: 3px;
                    vertical-align: baseline;
                    user-select: none;
                    box-shadow: 0 1px 1px rgba(0,0,0,0.1);
                    color: white !important;
                }
                .mpp-tag-remove {
                    margin-left: 6px;
                    cursor: pointer;
                    font-weight: normal;
                    opacity: 0.8;
                }
                .mpp-tag-remove:hover {
                    opacity: 1;
                    color: #ffcccc;
                }
                .simrs-pill-dropdown {
                    position: absolute;
                    top: 100%;
                    left: 0;
                    z-index: 9999;
                    width: 100%;
                    background: var(--pill-transparent-color, #ffffff);
                    border: 1px solid var(--pill-solid-color, #3c8dbc);
                    box-shadow: 0 4px 6px rgba(0,0,0,0.1);
                    max-height: 240px;
                    overflow-y: auto;
                    display: none;
                    margin-top: -1px;
                    padding: 0;
                    list-style: none;
                }
                .simrs-pill-dropdown li {
                    padding: 8px 12px;
                    cursor: pointer;
                    border-bottom: 1px solid rgba(0,0,0,0.05);
                    font-size: 14px;
                    color: var(--pill-text-color, #333);
                }
                .simrs-pill-dropdown li.pill-selectable.active,
                .simrs-pill-dropdown li.pill-selectable:hover {
                    background-color: var(--pill-solid-color, #3c8dbc);
                    color: white;
                }
                .simrs-pill-dropdown li.pill-group-header {
                    background-color: #eef2f7;
                    color: #2c3e50;
                    font-weight: bold;
                    font-size: 12px;
                    text-transform: uppercase;
                    letter-spacing: 0.4px;
                    cursor: default;
                    padding: 6px 12px;
                }
                .simrs-pill-dropdown li.pill-sub-header {
                    background-color: #f8fafc;
                    color: #555;
                    font-weight: 600;
                    font-style: italic;
                    font-size: 12.5px;
                    cursor: default;
                    padding: 6px 12px;
                }
                .simrs-pill-dropdown li.pill-indented {
                    padding-left: 24px;
                }
                .simrs-pill-dropdown li.pill-ai-item {
                    background-color: #fef9e7;
                    border-left: 3px solid #f39c12;
                }
                .simrs-pill-dropdown .pill-ai-badge {
                    display: inline-block;
                    background: #f39c12;
                    color: #fff;
                    font-size: 10px;
                    font-weight: bold;
                    padding: 1px 5px;
                    border-radius: 3px;
                    margin-right: 6px;
                    vertical-align: middle;
                }
            `;
            document.head.appendChild(style);
        }

        this.hiddenIds = document.createElement('input');
        this.hiddenIds.type = 'hidden';
        this.hiddenIds.name = this.options.inputName + '_ids[]';
        this.hiddenIds.id = this.options.inputName + '_ids';

        this.hiddenHtml = document.createElement('input');
        this.hiddenHtml.type = 'hidden';
        this.hiddenHtml.name = this.options.inputName + '_html';
        this.hiddenHtml.id = this.options.inputName + '_html';

        this.dropdown = document.createElement('ul');
        this.dropdown.className = 'simrs-pill-dropdown';

        this.container.appendChild(this.editor);
        this.container.appendChild(this.hiddenIds);
        this.container.appendChild(this.hiddenHtml);
        this.container.appendChild(this.dropdown);

        const colorMap = {
            'bg-red': { solid: '#dd4b39', transparent: '#fceceb', text: '#333' },
            'bg-aqua': { solid: '#00c0ef', transparent: '#e5f8fd', text: '#333' },
            'bg-green': { solid: '#00a65a', transparent: '#e5f6ee', text: '#333' },
            'bg-yellow': { solid: '#f39c12', transparent: '#fef5e7', text: '#333' },
            'default': { solid: '#3c8dbc', transparent: '#ecf3f8', text: '#333' }
        };
        const colors = colorMap[this.options.pillColorClass] || colorMap['default'];
        this.dropdown.style.setProperty('--pill-solid-color', colors.solid);
        this.dropdown.style.setProperty('--pill-transparent-color', colors.transparent);
        this.dropdown.style.setProperty('--pill-text-color', colors.text);

        this.selectedIds = new Set();
        this.activeIndex = -1;
        this.currentFilter = '';
        this.savedRange = null;

        this.attachEvents();
        this.updateHiddenValues();
    }

    attachEvents() {
        const _this = this;

        this.editor.addEventListener('focus', function() {
            _this.showDropdown();
        });

        this.editor.addEventListener('blur', function() {
            setTimeout(() => {
                const activeEl = document.activeElement;
                if ((!activeEl || !activeEl.closest('.simrs-pill-dropdown')) && activeEl !== _this.editor) {
                    _this.hideDropdown();
                }
            }, 200);
        });

        document.addEventListener('mousedown', function(e) {
            if (_this.dropdown.style.display === 'block') {
                if (!_this.container.contains(e.target)) {
                    _this.hideDropdown();
                }
            }
        });

        this.editor.addEventListener('input', function() {
            _this.updateHiddenValues();
            _this.filterDropdown();
        });

        this.editor.addEventListener('keydown', function(e) {
            if (_this.dropdown.style.display === 'block') {
                const items = _this.dropdown.querySelectorAll('li.pill-selectable');
                if (items.length > 0) {
                    if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        _this.activeIndex = (_this.activeIndex + 1) % items.length;
                        _this.highlightDropdownItem(items);
                        return;
                    } else if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        _this.activeIndex = (_this.activeIndex - 1 + items.length) % items.length;
                        _this.highlightDropdownItem(items);
                        return;
                    } else if (e.key === 'Enter') {
                        e.preventDefault();
                        if (_this.activeIndex >= 0 && _this.activeIndex < items.length) {
                            items[_this.activeIndex].click();
                        }
                        return;
                    }
                }
            }

            if (e.key === 'Enter') {
                e.preventDefault();
                document.execCommand('insertLineBreak');
            }
        });

        const observer = new MutationObserver(function(mutations) {
            let changed = false;
            mutations.forEach(function(mutation) {
                if (mutation.removedNodes.length > 0) {
                    mutation.removedNodes.forEach(function(node) {
                        if (node.nodeType === 1 && node.classList.contains('mpp-tag-pill')) {
                            const id = node.getAttribute('data-id');
                            _this.selectedIds.delete(id);
                            changed = true;
                        }
                    });
                }
            });
            if (changed) {
                _this.updateHiddenValues();
                if (_this.dropdown.style.display === 'block') {
                    _this.renderDropdownItems();
                }
            }
        });

        observer.observe(this.editor, { childList: true, subtree: true });

        this.editor.addEventListener('mouseup', function() {
            _this.saveCursorRange();
        });

        this.editor.addEventListener('keyup', function() {
            _this.saveCursorRange();
        });

        this.editor.addEventListener('click', function(e) {
            if (_this.isReadOnly) return;

            if (e.target.classList.contains('mpp-tag-remove') || e.target.closest('.mpp-tag-remove')) {
                const pill = e.target.closest('.mpp-tag-pill');
                if (pill) {
                    pill.remove();
                }
            } else {
                _this.saveCursorRange();
                _this.showDropdown();
            }
        });
    }

    /**
     * Memperbarui dataSource secara dinamis (misal dari hasil AJAX AI suggestions).
     * @param {Array} newDataSource
     */
    updateDataSource(newDataSource) {
        this.options.dataSource = Array.isArray(newDataSource) ? newDataSource : [];
        if (this.dropdown && this.dropdown.style.display === 'block') {
            this.renderDropdownItems();
        }
    }

    /**
     * Membersihkan HTML sebelum disisipkan ke contenteditable untuk mencegah DOM XSS.
     * @param {string} rawHtml
     * @return {string}
     */
    sanitizeHtml(rawHtml) {
        if (rawHtml === null || typeof rawHtml === 'undefined') return '';
        const template = document.createElement('template');
        template.innerHTML = String(rawHtml);
        const blockedTags = template.content.querySelectorAll('script, iframe, object, embed, style, link, meta, base');
        blockedTags.forEach(el => el.remove());
        const allEls = template.content.querySelectorAll('*');
        allEls.forEach(el => {
            if (el.tagName === 'A') {
                const onclickAttr = (el.getAttribute('onclick') || '').trim();
                const hrefAttr = (el.getAttribute('href') || '').trim().toLowerCase();
                if (onclickAttr.indexOf('lihatDetailFormA') !== -1 || el.classList.contains('mpp-preview-forma-link')) {
                    el.classList.add('mpp-preview-forma-link');
                    el.setAttribute('data-action', 'lihatDetailFormA');
                    if (!hrefAttr || hrefAttr.startsWith('javascript:')) {
                        el.setAttribute('href', '#');
                    }
                }
            }
            Array.from(el.attributes).forEach(attr => {
                const name = attr.name.toLowerCase();
                const val = (attr.value || '').trim().toLowerCase();
                if (name.startsWith('on') || val.startsWith('javascript:')) {
                    el.removeAttribute(attr.name);
                }
            });
        });
        return template.innerHTML;
    }

    getWordUnderCursor() {
        const sel = window.getSelection();
        if (!sel.rangeCount) return '';
        const range = sel.getRangeAt(0);
        if (range.startContainer.nodeType !== Node.TEXT_NODE) return '';

        const textBeforeCursor = range.startContainer.textContent.substring(0, range.startOffset);
        const words = textBeforeCursor.split(/[\s\u00A0]+/);
        return words[words.length - 1].toLowerCase();
    }

    filterDropdown() {
        if (this.isReadOnly) return;
        if (this.editor.getAttribute('contenteditable') === 'false') return;
        const query = this.getWordUnderCursor();
        this.currentFilter = query;
        this.renderDropdownItems();
        if (this.dropdown.querySelectorAll('li').length > 0) {
            this.dropdown.style.display = 'block';
        } else {
            this.hideDropdown();
        }
    }

    showDropdown() {
        if (this.isReadOnly) return;
        if (this.editor.getAttribute('contenteditable') === 'false') return;
        this.currentFilter = '';
        this.renderDropdownItems();
        if (this.dropdown.querySelectorAll('li').length > 0) {
            this.dropdown.style.display = 'block';
        }
    }

    /**
     * Memfokuskan editor di posisi akhir teks lalu membuka dropdown daftar opsi.
     */
    showDropdownAtEnd() {
        if (this.isReadOnly) return;
        if (this.editor.getAttribute('contenteditable') === 'false') return;
        this.editor.focus();
        const range = document.createRange();
        range.selectNodeContents(this.editor);
        range.collapse(false);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        this.savedRange = range.cloneRange();
        this.showDropdown();
    }

    hideDropdown() {
        this.dropdown.style.display = 'none';
        this.activeIndex = -1;
    }

    highlightDropdownItem(items) {
        items.forEach((item, index) => {
            if (index === this.activeIndex) {
                item.classList.add('active');
                item.scrollIntoView({ block: 'nearest' });
            } else {
                item.classList.remove('active');
            }
        });
    }

    renderDropdownItems() {
        this.dropdown.innerHTML = '';
        this.activeIndex = -1;
        let count = 0;

        const _this = this;
        const source = Array.isArray(this.options.dataSource) ? this.options.dataSource : [];

        source.forEach(function(item) {
            if (!item) return;

            if (item.is_group_header) {
                if (_this.currentFilter) return;
                const li = document.createElement('li');
                li.className = 'pill-group-header';
                li.textContent = item.text || '';
                li.addEventListener('mousedown', function(e) { e.preventDefault(); });
                _this.dropdown.appendChild(li);
                return;
            }

            if (item.is_sub_header) {
                if (_this.currentFilter) return;
                const li = document.createElement('li');
                li.className = 'pill-sub-header';
                li.textContent = item.text || '';
                li.addEventListener('mousedown', function(e) { e.preventDefault(); });
                _this.dropdown.appendChild(li);
                return;
            }

            if (_this.selectedIds.has(String(item.id))) return;

            const itemText = String(item.text || '');
            if (_this.currentFilter && !itemText.toLowerCase().includes(_this.currentFilter)) return;

            const li = document.createElement('li');
            li.className = 'pill-selectable';
            if (item.indented) li.classList.add('pill-indented');
            if (item.is_ai_suggestion) li.classList.add('pill-ai-item');
            li.setAttribute('data-id', item.id);

            if (item.is_ai_suggestion) {
                const badge = document.createElement('span');
                badge.className = 'pill-ai-badge';
                badge.textContent = 'Saran AI';
                li.appendChild(badge);
                li.appendChild(document.createTextNode(itemText));
            } else {
                li.textContent = itemText;
            }

            li.addEventListener('mousedown', function(e) {
                e.preventDefault();
                _this.saveCursorRange();
            });

            li.addEventListener('click', function() {
                if (item.is_ai_suggestion && item.raw_html) {
                    _this.insertRawHtml(item.raw_html);
                } else {
                    const customSuffix = (item.is_custom && typeof _this.options.onCustomPill === 'function')
                        ? _this.options.onCustomPill(item)
                        : null;
                    _this.insertPill(item.id, itemText, customSuffix);
                }
                _this.hideDropdown();
            });

            _this.dropdown.appendChild(li);
            count++;
        });

        if (count === 0) {
            const li = document.createElement('li');
            li.innerHTML = source.length === 0
                ? '<em>Belum ada item Form A Hal 2 aktif &mdash; ketik teks bebas di sini...</em>'
                : '<em>Ketik teks bebas jika tidak ada di daftar...</em>';
            li.style.color = '#999';
            li.style.cursor = 'default';
            this.dropdown.appendChild(li);
        }
    }

    isValidEditableRange(range) {
        if (!range) return false;
        const containerNode = range.commonAncestorContainer;
        if (!containerNode || !this.editor.contains(containerNode)) return false;
        const el = containerNode.nodeType === Node.ELEMENT_NODE ? containerNode : containerNode.parentElement;
        if (el) {
            const lockedAncestor = el.closest('[contenteditable="false"]');
            if (lockedAncestor && this.editor.contains(lockedAncestor) && lockedAncestor !== this.editor) {
                return false;
            }
        }
        return true;
    }

    saveCursorRange() {
        const sel = window.getSelection();
        if (sel.rangeCount > 0) {
            const range = sel.getRangeAt(0);
            if (this.isValidEditableRange(range)) {
                this.savedRange = range.cloneRange();
            }
        }
    }

    /**
     * Menyisipkan HTML saran AI secara aman ke dalam editor dan menyelaraskan nilai tersembunyi.
     * @param {string} rawHtml
     */
    insertRawHtml(rawHtml) {
        const clean = this.sanitizeHtml(rawHtml);
        if (!clean) return;
        this.editor.focus();
        const existing = this.editor.innerHTML.trim();
        this.editor.innerHTML = existing ? (existing + ' ' + clean) : clean;

        const range = document.createRange();
        range.selectNodeContents(this.editor);
        range.collapse(false);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);

        this.updateHiddenValues();
    }

    insertPill(id, text, customSuffix = null) {
        const filterStr = this.currentFilter || '';

        this.editor.focus();
        const sel = window.getSelection();

        let range;
        if (this.isValidEditableRange(this.savedRange)) {
            sel.removeAllRanges();
            sel.addRange(this.savedRange);
            range = this.savedRange;
        } else if (sel.rangeCount > 0 && this.isValidEditableRange(sel.getRangeAt(0))) {
            range = sel.getRangeAt(0);
        } else {
            range = document.createRange();
            range.selectNodeContents(this.editor);
            range.collapse(false);
            sel.removeAllRanges();
            sel.addRange(range);
        }

        if (filterStr && range.startContainer.nodeType === Node.TEXT_NODE) {
            const node = range.startContainer;
            const startPos = Math.max(0, range.startOffset - filterStr.length);
            node.deleteData(startPos, filterStr.length);
        }

        const pill = document.createElement('span');
        pill.className = 'mpp-tag-pill ' + this.options.pillColorClass;
        pill.contentEditable = 'false';
        pill.setAttribute('data-id', id);

        pill.appendChild(document.createTextNode(String(text) + ' '));
        const removeIcon = document.createElement('i');
        removeIcon.className = 'fa fa-times mpp-tag-remove';
        removeIcon.title = 'Hapus';
        pill.appendChild(removeIcon);

        const spaceBefore = document.createTextNode('\u00A0');

        let spaceAfter;
        if (typeof customSuffix === 'string' && customSuffix.length > 0) {
            spaceAfter = document.createTextNode(customSuffix);
        } else if (this.options.appendComma) {
            spaceAfter = document.createTextNode(', \u00A0');
        } else {
            spaceAfter = document.createTextNode('\u00A0');
        }

        range.insertNode(spaceAfter);
        range.insertNode(pill);
        range.insertNode(spaceBefore);

        range.setStartAfter(spaceAfter);
        range.setEndAfter(spaceAfter);
        sel.removeAllRanges();
        sel.addRange(range);

        this.selectedIds.add(String(id));
        this.updateHiddenValues();
    }

    updateHiddenValues() {
        const currentIds = [];
        const pills = this.editor.querySelectorAll('.mpp-tag-pill');
        pills.forEach(p => {
            currentIds.push(p.getAttribute('data-id'));
        });

        this.selectedIds = new Set(currentIds);
        this.hiddenIds.value = JSON.stringify(currentIds);
        this.hiddenHtml.value = this.editor.innerHTML;

        if (typeof this.options.onChanged === 'function') {
            this.options.onChanged(currentIds, this.editor.innerHTML);
        }
    }

    // External API
    setValue(htmlContent) {
        this.editor.innerHTML = this.sanitizeHtml(htmlContent);
        this.updateHiddenValues();
    }

    setReadOnly(isReadOnly) {
        this.isReadOnly = isReadOnly;
        if (isReadOnly) {
            this.editor.setAttribute('contenteditable', 'false');
            this.editor.style.backgroundColor = '#f4f4f4';
            this.editor.style.cursor = 'not-allowed';
            const removes = this.editor.querySelectorAll('.mpp-tag-remove');
            removes.forEach(el => el.style.display = 'none');
        } else {
            this.editor.setAttribute('contenteditable', 'true');
            this.editor.style.backgroundColor = '#fff';
            this.editor.style.cursor = 'text';
            const removes = this.editor.querySelectorAll('.mpp-tag-remove');
            removes.forEach(el => el.style.display = 'inline-block');
        }
    }

    getHtml() {
        return this.hiddenHtml.value;
    }

    getIds() {
        return JSON.parse(this.hiddenIds.value || '[]');
    }
}

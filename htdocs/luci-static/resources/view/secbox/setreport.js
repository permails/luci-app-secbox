'use strict';
'require view';
'require rpc';
'require ui';
'require uci';

const callSecboxReport = rpc.declare({ object: 'luci.secbox', method: 'report', expect: {} });
const callSecboxSearch = rpc.declare({ object: 'luci.secbox', method: 'search', params: ['query'], expect: {} });
const callSecboxContent = rpc.declare({ object: 'luci.secbox', method: 'content', params: ['set', 'only_hits'], expect: {} });
const callSecboxAddRule = rpc.declare({ object: 'luci.secbox', method: 'add_rule', params: ['list', 'value', 'comment'], expect: {} });

if (!document.getElementById('secbox-theme-css')) {
	document.head.appendChild(E('link', {
		'id': 'secbox-theme-css',
		'rel': 'stylesheet',
		'type': 'text/css',
		'href': L.resource('view/secbox/custom.css') + '?v=2612'
	}));
}

function handleAction(report, ev) {
	if (ev === 'search') {
		const triggerSearch = function () {
			let searchInput = document.getElementById('search');
			let ip = searchInput ? searchInput.value.trim().toLowerCase() : '';

			if (ip) {
				if (!/^[a-zA-Z0-9.:_/-]+$/.test(ip)) {
					document.getElementById('result').textContent = _('Invalid IP, CIDR, or domain format.');
					return;
				}
				window._lastSearchedIP = ip;
				document.getElementById('result').textContent = _('Search is running, please wait...');
				callSecboxSearch(ip).then(function (res) {
					const el = document.getElementById('result');
					if (!el) return;
					if (res && res.matches && res.matches.length) {
						el.textContent = res.matches.map(m => `${m.set}: ${m.element}${m.packets > 0 ? ` (${m.packets} hits)` : ''}`).join('\n');
					} else {
						el.textContent = _('No matching entries found in active SecBox sets.');
					}
				}).catch(function (e) {
					const el = document.getElementById('result');
					if (el) el.textContent = e.message || _('Search failed.');
				});
			}
		};

		const appendToList = function (listNameKey, listLabel) {
			const ip = window._lastSearchedIP || (document.getElementById('search')?.value || '').trim();
			if (!ip) {
				ui.addNotification(null, E('p', _('Please enter or search an IP first.')), 'warning');
				return;
			}
			return callSecboxAddRule(listNameKey, ip, 'Quick action').then(function (res) {
				if (res && res.ok) {
					ui.addNotification(null, E('p', _('Successfully added "%s" to %s and reloaded!').format(ip, listLabel)), 'info');
				} else {
					ui.addNotification(null, E('p', res?.error || _('Failed to update list.')), 'warning');
				}
			}).catch(function (e) {
				ui.addNotification(null, E('p', _('Failed to update list: %s').format(e.message)), 'error');
			});
		};

		ui.showModal(_('IP Search & Quick Action'), [
			E('p', _('Search the SecBox-related Sets for a specific IP and take quick actions.')),
			E('div', { 'class': 'left', 'style': 'display:flex; flex-direction:column; margin-bottom:.5em;' }, [
				E('label', { 'style': 'padding-top:.5em', 'id': 'run' }, [
					E('input', {
						'class': 'cbi-input-text',
						'placeholder': '192.168.0.1 or domain',
						'style': 'width:300px; padding: 4px 8px;',
						'spellcheck': 'false',
						'id': 'search',
						'keydown': function (e) {
							if (e.key === 'Enter') {
								e.preventDefault();
								triggerSearch();
							}
						}
					})
				])
			]),
			E('div', { 'class': 'left', 'style': 'display:flex; flex-direction:column' }, [
				E('h5', _('Result')),
				E('textarea', {
					'id': 'result',
					'style': 'width: 100% !important; margin-top:.5em; padding: 6px; font-family: monospace; font-size:12px; border-radius:4px;',
					'readonly': 'readonly',
					'wrap': 'off',
					'rows': 15
				})
			]),
			E('div', { 'style': 'display:flex; justify-content:space-between; align-items:center; margin-top:1em;' }, [
				E('div', {}, [
					E('button', {
						'class': 'btn cbi-button cbi-button-action',
						'style': 'margin-right:.4em;',
						'click': ui.createHandlerFn(this, function () {
							return appendToList('allowlist', _('Allowlist'));
						})
					}, [_('+ Add to Allowlist')]),
					E('button', {
						'class': 'btn cbi-button cbi-button-negative',
						'click': ui.createHandlerFn(this, function () {
							return appendToList('blocklist', _('Blocklist'));
						})
					}, [_('+ Add to Blocklist')])
				]),
				E('div', {}, [
					E('button', {
						'class': 'btn cbi-button',
						'style': 'margin-right:.4em;',
						'click': ui.hideModal
					}, _('Close')),
					E('button', {
						'class': 'btn cbi-button-positive important',
						'click': ui.createHandlerFn(this, function () {
							triggerSearch();
						})
					}, _('Search IP'))
				])
			])
		]);
		document.getElementById('search').focus();
	}
	if (ev === 'content') {
		let selectOption = [E('option', { value: '' }, [_('-- Set Selection --')])];
		const setNames = report && report[0] && report[0].sets ? Object.keys(report[0].sets).sort() : [];
		setNames.forEach(name => {
			selectOption.push(E('option', { 'value': name }, name));
		});
		ui.showModal(_('Set Content'), [
			E('p', _('List the elements of a specific SecBox-related Set.')),
			E('div', { 'class': 'left', 'style': 'display:flex; flex-direction:column' }, [
				E('label', { 'class': 'cbi-input-select', 'style': 'padding-top:.5em', 'id': 'run' }, [
					E('h5', _('Set Name')),
					E('select', { 'class': 'cbi-input-select', 'id': 'set' },
						selectOption
					)
				]),
			]),
			E('div', { 'class': 'left', 'style': 'display:flex; flex-direction:column' }, [
				E('label', { 'class': 'cbi-checkbox', 'style': 'padding-top:.5em' }, [
					E('input', {
						'class': 'cbi-checkbox',
						'data-update': 'click change',
						'type': 'checkbox',
						'id': 'chkFilter',
						'disabled': 'disabled',
						'value': 'true'
					}),
					E('span', { 'style': 'margin-left: .5em;' }, _('Show only Set elements with hits'))
				]),
			]),
			E('div', { 'class': 'left', 'style': 'display:flex; flex-direction:column' }, [
				E('h5', _('Result')),
				E('textarea', {
					'id': 'result',
					'style': 'width: 100% !important; margin-top:.5em; padding: 5px; font-family: monospace',
					'readonly': 'readonly',
					'wrap': 'off',
					'rows': 20
				})
			]),
			E('div', { 'class': 'right' }, [
				E('button', {
					'class': 'btn cbi-button',
					'style': 'float:none; margin-right:.4em;',
					'click': ui.hideModal
				}, _('Cancel')),
				' ',
				E('button', {
					'class': 'btn cbi-button-action',
					'click': ui.createHandlerFn(this, function () {
						const checkbox = document.getElementById('chkFilter');
						const isChecked = checkbox.checked ? 'true' : 'false';
						let set = document.getElementById('set').value;
						if (set) {
							document.getElementById('result').textContent = _('Collecting Set content, please wait...');
							return callSecboxContent(set, isChecked === 'true').then(function (res) {
								let result = document.getElementById('result');
								result.textContent = (res && res.elements && res.elements.length) ? res.elements.join('\n') : _('No elements in this set.');
							});
						}
						document.getElementById('set').focus();
					})
				}, _('Show Content'))
			])
		]);
		if (uci.get('secbox', 'global', 'ban_nftcount') === '1') {
			const chk = document.querySelector('#chkFilter');
			if (chk) {
				chk.removeAttribute('disabled');
			}
		}
		document.getElementById('set').focus();
	}
	if (ev === 'map') {
		const modal = ui.showModal(null, [
			E('div', {
				id: 'mapModal',
				style: 'position: relative;'
			}, [
				E('iframe', {
					id: 'mapFrame',
					src: L.resource('view/secbox/map.html'),
					style: 'width: 100%; height: 80vh; border: none;'
				}),
			]),
			E('div', { 'class': 'right' }, [
				E('button', {
					'class': 'btn cbi-button',
					'click': ui.createHandlerFn(this, function () {
						ui.hideModal();
						sessionStorage.clear();
						location.reload();
					})
				}, _('Cancel')),
				' ',
				E('button', {
					'class': 'btn cbi-button-action',
					'click': ui.createHandlerFn(this, function () {
						let iframe = document.getElementById('mapFrame');
						iframe.contentWindow.location.reload();
					})
				}, _('Map Reset'))
			])
		]);
		modal.style.maxWidth = '90%';
		document.getElementById('mapModal').focus();
	}
}

return view.extend({
	load: function () {
		return Promise.all([
			L.resolveDefault(callSecboxReport(), {}),
			uci.load('secbox').catch(() => 0)
		]);
	},

	render: function (report) {
		let sum = (report && report[0]) ? report[0] : {};
		let mapData = Array.isArray(sum.map_data) ? sum.map_data : [];
		let notMsg = false;

		function fmtCount(value, emptyText) {
			const text = String(value ?? '').trim();
			if (!text || text === '-') {
				return emptyText !== undefined ? emptyText : '0';
			}
			if (!/^\d+$/.test(text)) {
				return text;
			}
			return text.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
		}

		function fmtTimestamp(raw) {
			const text = String(raw || '').trim();
			if (!text || text === '-') return '';
			const m = text.match(/date\s*\/\s*time:\s*([^,]+),\s*mode:\s*([^,]+),\s*duration:\s*(.+)/i);
			if (m) {
				return `${m[1].trim()} (${m[2].trim()}, ${m[3].trim()})`;
			}
			return text;
		}

		function hitStats(sets) {
			const stats = { 'sets': 0, 'counted': 0, 'total': 0, 'hits': [], 'worst': [] };

			Object.keys(sets || {}).forEach(function (key) {
				const set = sets[key];
				stats.sets++;
				if (`${set.cnt_inbound ?? ''}${set.cnt_outbound ?? ''}` === '') {
					return;
				}
				const count = (parseInt(set.cnt_inbound, 10) || 0) + (parseInt(set.cnt_outbound, 10) || 0);
				const elements = parseInt(String(set.cnt_elements).replace(/\D/g, ''), 10) || 0;
				stats.counted++;
				stats.total += count;
				if (count > 0) {
					stats.hits.push({ 'name': key, 'elements': elements, 'hits': count, 'value': count });
				}
				stats.worst.push({ 'name': key, 'elements': elements, 'hits': count, 'value': elements });
			});
			stats.hits.sort(function (a, b) { return b.value - a.value; });
			stats.worst.sort(function (a, b) { return (a.hits - b.hits) || (b.value - a.value); });
			return stats;
		}

		function dirNode(direction, count, bold) {
			const dirText = (direction && direction !== '-') ? direction : '-';
			const attrs = bold
				? { 'style': 'font-weight: 600; text-align: left !important;' }
				: { 'style': 'text-align: left !important;' };
			if (!count) {
				return E('span', attrs, [dirText]);
			}
			return E('span', attrs, [
				dirText, bold ? ' (' : ': (',
				fmtCount(count),
				')'
			]);
		}

		const setKeys = sum.sets ? Object.keys(sum.sets).sort() : [];
		const rowSets = [];
		const tblSets = E('table', { 'class': 'table cbi-section-table', 'id': 'sets', 'style': 'table-layout: fixed; width: 100%;' }, [
			E('tr', { 'class': 'tr cbi-section-table-titles' }, [
				E('th', { 'class': 'th cbi-section-table-cell', 'style': 'width: 18%; text-align: left !important;' }, [_('Rule List Name')]),
				E('th', { 'class': 'th cbi-section-table-cell', 'style': 'width: 10%; text-align: left !important;' }, [_('Entries')]),
				E('th', { 'class': 'th cbi-section-table-cell', 'style': 'width: 12%; text-align: left !important;' }, [_('Inbound Hits')]),
				E('th', { 'class': 'th cbi-section-table-cell', 'style': 'width: 12%; text-align: left !important;' }, [_('Outbound Hits')]),
				E('th', { 'class': 'th cbi-section-table-cell', 'style': 'width: 12%; text-align: left !important;' }, [_('Port / Protocol')]),
				E('th', { 'class': 'th cbi-section-table-cell', 'style': 'width: 36%; text-align: left !important;' }, [_('Sample Entries (max. 50)')])
			])
		]);

		if (setKeys.length > 0) {
			setKeys.forEach(function (key) {
				const setObj = sum.sets[key] || {};
				const setElements = Array.isArray(setObj.set_elements) ? setObj.set_elements.join(', ') : '';
				rowSets.push([
					E('span', { 'class': 'secbox-mono', 'style': 'font-weight: 600;' }, key),
					E('span', { 'class': 'secbox-mono' }, fmtCount(setObj.cnt_elements)),
					dirNode(setObj.inbound, setObj.cnt_inbound, false),
					dirNode(setObj.outbound, setObj.cnt_outbound, false),
					setObj.port && setObj.port !== '-' ? E('span', { 'class': 'secbox-mono' }, setObj.port) : E('span', { 'class': 'secbox-muted' }, ['-']),
					setElements ? E('span', { 'class': 'secbox-mono', 'style': 'white-space: normal; word-break: break-all;' }, setElements) : E('span', { 'class': 'secbox-muted' }, [_('None')])
				]);
			});
			rowSets.push([
				E('span', { 'style': 'font-weight: 600;' }, [_('Total') + ' (' + sum.sum_sets + ')']),
				E('span', { 'class': 'secbox-mono', 'style': 'font-weight: 600;' }, fmtCount(sum.sum_cntelements)),
				dirNode(sum.sum_setinbound, sum.sum_cntinbound, true),
				dirNode(sum.sum_setoutbound, sum.sum_cntoutbound, true),
				E('span', { 'style': 'font-weight: 600;' }, sum.sum_setports || '-'),
				E('span', { 'class': 'secbox-mono', 'style': 'font-weight: 600;' }, fmtCount(sum.sum_setelements))
			]);
			cbi_update_table(tblSets, rowSets);
		} else {
			tblSets.appendChild(E('tr', { 'class': 'tr cbi-section-table-row cbi-rowstyle-1' }, [
				E('td', { 'colspan': 6, 'class': 'td cbi-section-table-cell secbox-muted', 'style': 'text-align: center !important; padding: 16px !important;' }, [
					_('No Set details available yet.')
				])
			]));
		}

		const hits = hitStats(sum.sets);

		function renderStatRow(label, desc, val, idx, isText, isMono) {
			const hasVal = val !== undefined && val !== null && String(val).trim() !== '' && String(val).trim() !== '-';
			const displayNode = isText
				? (hasVal ? E('span', { 'class': isMono ? 'secbox-mono' : '' }, [String(val)]) : E('span', { 'class': 'secbox-muted' }, [_('Not generated yet')]))
				: E('span', { 'class': 'secbox-mono' }, [fmtCount(val)]);
			return E('tr', { 'class': 'tr cbi-section-table-row cbi-rowstyle-' + ((idx % 2) ? 2 : 1) }, [
				E('td', { 'class': 'td cbi-section-table-cell op-col-key', 'style': 'width: 56% !important; text-align: left !important;' }, [
					E('div', { 'style': 'font-weight: 600;' }, [label]),
					desc ? E('div', { 'class': 'secbox-muted', 'style': 'font-size: 11.5px; margin-top: 2px;' }, [desc]) : ''
				]),
				E('td', { 'class': 'td cbi-section-table-cell op-col-val', 'style': 'width: 44% !important; text-align: left !important; white-space: normal !important; word-break: break-word;' }, [displayNode])
			]);
		}

		function renderTopPanel(title, hint, list) {
			const rows = list.slice(0, 10).map(function (item, index) {
				return E('tr', { 'class': 'tr cbi-section-table-row cbi-rowstyle-' + ((index % 2) ? 2 : 1) }, [
					E('td', { 'class': 'td cbi-section-table-cell secbox-mono', 'style': 'width: 50% !important; text-align: left !important; font-weight: 600;' }, [item.name]),
					E('td', { 'class': 'td cbi-section-table-cell secbox-mono', 'style': 'width: 25% !important; text-align: left !important;' }, [fmtCount(item.elements)]),
					E('td', { 'class': 'td cbi-section-table-cell secbox-mono', 'style': 'width: 25% !important; text-align: left !important; font-weight: 600;' }, [fmtCount(item.hits)])
				]);
			});

			return E('div', { 'class': 'secbox-panel' }, [
				E('div', { 'class': 'op-card' }, [
					E('div', { 'class': 'op-card-head-row' }, [
						E('div', { 'class': 'op-card-header' }, [title]),
						hint ? E('span', { 'class': 'secbox-muted', 'style': 'font-size: 12px;' }, [hint]) : ''
					]),
					E('div', { 'class': 'op-card-body', 'style': 'padding: 0; overflow: hidden;' }, [
						E('table', { 'class': 'table cbi-section-table', 'style': 'table-layout: fixed; width: 100%;' }, [
							E('tr', { 'class': 'tr cbi-section-table-titles' }, [
								E('th', { 'class': 'th cbi-section-table-cell', 'style': 'width: 50% !important; text-align: left !important;' }, [_('Rule List Name')]),
								E('th', { 'class': 'th cbi-section-table-cell', 'style': 'width: 25% !important; text-align: left !important;' }, [_('Entries')]),
								E('th', { 'class': 'th cbi-section-table-cell', 'style': 'width: 25% !important; text-align: left !important;' }, [_('Hits')])
							]),
							E('tbody', {}, rows.length ? rows : [
								E('tr', { 'class': 'tr cbi-section-table-row cbi-rowstyle-1' }, [
									E('td', { 'colspan': 3, 'class': 'td cbi-section-table-cell secbox-muted', 'style': 'text-align: center !important; padding: 16px !important;' }, [
										_('No Set statistics available yet.')
									])
								])
							])
						])
					])
				])
			]);
		}

		const blockMetrics = [
			[_('Connection Flood (SYN)'), sum.sum_synflood, _('Stops sudden bursts of fake connection requests meant to exhaust router memory or freeze your network.')],
			[_('UDP Traffic Flood'), sum.sum_udpflood, _('Drops massive bursts of junk external UDP traffic that try to clog your internet bandwidth.')],
			[_('Excessive Ping (ICMP)'), sum.sum_icmpflood, _('Limits repeated external Ping probes used to check if your router is online or slow it down.')],
			[_('Stray Unknown Packets'), sum.sum_ctinvalid, _('Drops orphan packets that do not belong to any real connection, saving CPU and reducing attack surface.')],
			[_('Malformed Control Packets'), sum.sum_tcpinvalid, _('Blocks corrupted or impossible packet patterns used by attackers to probe ports or bypass firewalls.')],
			[_('Fake Local-IP Packets (BCP38)'), sum.sum_bcp38, _('Stops packets arriving from the internet that pretend to come from your home LAN or reserved addresses.')]
		];

		const style = E('style', { 'type': 'text/css' }, [
			'#ban-report-grid .op-grid-2 { display: grid; gap: 16px; grid-template-columns: repeat(2, 1fr); margin-bottom: 16px; align-items: stretch; }' +
			'#ban-report-grid .op-grid-2 > .secbox-panel { margin-bottom: 0; display: flex; flex-direction: column; }' +
			'#ban-report-grid .op-grid-2 > .secbox-panel > .op-card { flex: 1; display: flex; flex-direction: column; }' +
			'#ban-report-grid .op-grid-2 > .secbox-panel > .op-card > .op-card-body { flex: 1; }' +
			'@media (max-width: 960px) { #ban-report-grid .op-grid-2 { grid-template-columns: 1fr; } }' +
			'#ban-report-grid table.table .td { white-space: normal !important; word-break: break-word; text-align: left !important; }'
		]);

		const mapBtn = E('button', {
			'class': 'btn cbi-button cbi-button-neutral',
			'id': 'btnMap',
			'disabled': 'disabled',
			'click': ui.createHandlerFn(this, function () {
				if (mapData.length > 1) {
					sessionStorage.setItem('mapData', JSON.stringify(mapData));
					return handleAction([sum], 'map');
				} else if (!notMsg) {
					notMsg = true;
					return ui.addNotification(null, E('p', _('No GeoIP Map data!')), 'info');
				}
			})
		}, [_('Map...')]);

		if (uci.get('secbox', 'global', 'ban_nftcount') === '1'
			&& uci.get('secbox', 'global', 'ban_map') === '1'
			&& (uci.get('secbox', 'global', 'ban_allowlistonly') !== '1'
				|| (uci.get('secbox', 'global', 'ban_feedin') || '').includes('allowlist')
				|| (uci.get('secbox', 'global', 'ban_feedout') || '').includes('allowlist'))) {
			mapBtn.removeAttribute('disabled');
		}

		const expiryVal = uci.get('secbox', 'global', 'ban_nftexpiry') || '-';

		const page = E('div', { 'class': 'cbi-map secbox-view secbox-view-split', 'id': 'ban-report-grid' }, [
			style,

			/* Panel 1: Header & Quick Actions */
			E('div', { 'class': 'secbox-panel' }, [
				E('div', { 'style': 'display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; flex-wrap: wrap;' }, [
					E('div', {}, [
						E('h2', { 'name': 'content', 'style': 'margin-top: 0; margin-bottom: 6px;' }, [_('SecBox Set Reporting')]),
						E('div', { 'class': 'cbi-map-descr', 'style': 'margin-bottom: 0;' }, [
							_('View active rule counts, blocked traffic totals, IP lookup, and geographic distribution.')
						])
					]),
					E('div', { 'style': 'display: flex; align-items: center; gap: 8px; flex-wrap: wrap;' }, [
						E('button', {
							'class': 'btn cbi-button cbi-button-apply',
							'click': () => location.reload()
						}, [_('Refresh')]),
						E('button', {
							'class': 'btn cbi-button cbi-button-neutral',
							'click': ui.createHandlerFn(this, () => handleAction([sum], 'search'))
						}, [_('IP Search...')]),
						E('button', {
							'class': 'btn cbi-button cbi-button-neutral',
							'click': ui.createHandlerFn(this, () => handleAction([sum], 'content'))
						}, [_('Set Content...')]),
						mapBtn
					])
				])
			]),

			/* Panel 2 & 3: Overview & Auto-Added (3 symmetrical rows each with descriptions) */
			E('div', { 'class': 'op-grid-2' }, [
				E('div', { 'class': 'secbox-panel' }, [
					E('div', { 'class': 'op-card' }, [
						E('div', { 'class': 'op-card-header' }, [_('Set Overview')]),
						E('div', { 'class': 'op-card-body', 'style': 'padding: 0; overflow: hidden;' }, [
							E('table', { 'class': 'table cbi-section-table' }, [
								renderStatRow(_('Active Rule Lists'), _('Number of security lists currently enabled (allowlist, blocklist, countries, threat feeds).'), sum.sum_sets, 0),
								renderStatRow(_('Total Rule Entries'), _('Total IP addresses, network ranges, and device MACs enforced right now.'), sum.sum_cntelements, 1),
								renderStatRow(_('Last Rule Refresh'), _('When protection rules were last loaded, how it started, and time taken.'), fmtTimestamp(sum.timestamp), 2, true, true)
							])
						])
					])
				]),
				E('div', { 'class': 'secbox-panel' }, [
					E('div', { 'class': 'op-card' }, [
						E('div', { 'class': 'op-card-header' }, [_('Auto-added IPs')]),
						E('div', { 'class': 'op-card-body', 'style': 'padding: 0; overflow: hidden;' }, [
							E('table', { 'class': 'table cbi-section-table' }, [
								renderStatRow(_('Auto-added to Allowlist'), _('Router public IPs and trusted domains resolved automatically in RAM.'), sum.autoadd_allow, 0),
								renderStatRow(_('Auto-added to Blocklist'), _('Attackers temporarily banned in RAM after triggering repeated failures.'), sum.autoadd_block, 1),
								renderStatRow(_('Auto-Ban Duration'), _('How long auto-banned IPs stay blocked before expiring automatically.'), expiryVal, 2, true, true)
							])
						])
					])
				])
			]),

			/* Panel 4: Blocked Packets with full 1-line explanations */
			E('div', { 'class': 'secbox-panel' }, [
				E('div', { 'class': 'op-card' }, [
					E('div', { 'class': 'op-card-head-row' }, [
						E('div', { 'class': 'op-card-header' }, [_('Blocked Packets')]),
						E('span', { 'class': 'secbox-muted', 'style': 'font-size: 12px;' }, [_('Total suspicious packets stopped since protection started')])
					]),
					E('div', { 'class': 'op-card-body', 'style': 'padding: 0; overflow: hidden;' }, [
						E('table', { 'class': 'table cbi-section-table', 'style': 'table-layout: fixed; width: 100%;' }, [
							E('thead', {}, [
								E('tr', { 'class': 'tr cbi-section-table-titles' }, [
									E('th', { 'class': 'th cbi-section-table-cell', 'style': 'width: 24%; text-align: left !important;' }, [_('Defense Type')]),
									E('th', { 'class': 'th cbi-section-table-cell', 'style': 'width: 14%; text-align: left !important;' }, [_('Blocked Count')]),
									E('th', { 'class': 'th cbi-section-table-cell', 'style': 'width: 62%; text-align: left !important;' }, [_('Protection & Purpose')])
								])
							]),
							E('tbody', {}, blockMetrics.map(function (m, idx) {
								return E('tr', { 'class': 'tr cbi-section-table-row cbi-rowstyle-' + ((idx % 2) ? 2 : 1) }, [
									E('td', { 'class': 'td cbi-section-table-cell', 'style': 'font-weight: 600;' }, [m[0]]),
									E('td', { 'class': 'td cbi-section-table-cell secbox-mono' }, [fmtCount(m[1])]),
									E('td', { 'class': 'td cbi-section-table-cell secbox-muted' }, [m[2]])
								]);
							}))
						])
					])
				])
			]),

			/* Panel 5 & 6: Top & Worst Sets side-by-side */
			E('div', { 'class': 'op-grid-2' }, [
				renderTopPanel(_('Top Sets (Most Hits)'), _('Most frequently triggered rule lists'), hits.hits),
				renderTopPanel(_('Worst Sets (Least Hits)'), _('Rarely hit lists occupying extra memory'), hits.worst)
			]),

			/* Panel 7: Set Details */
			E('div', { 'class': 'secbox-panel' }, [
				E('div', { 'class': 'op-card' }, [
					E('div', { 'class': 'op-card-head-row' }, [
						E('div', { 'class': 'op-card-header' }, [_('Set details')]),
						E('span', { 'class': 'secbox-muted', 'style': 'font-size: 12px;' }, [_('Enable Hit Counters in Settings to see how many times each list matched')])
					]),
					E('div', { 'class': 'op-card-body', 'style': 'padding: 0; overflow-x: auto;' }, [
						tblSets
					])
				])
			])
		]);

		return page;
	},
	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});

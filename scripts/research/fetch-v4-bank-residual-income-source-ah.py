#!/usr/bin/env python3
"""Fetch FY2025 annual statement rows for A-share and HSBC issuers.
Raw files stay untracked; the committed source snapshot retains their hashes
and the exact FY2025 rows used by the source-field audit."""
import argparse
import json
import os
import time

import akshare as ak


def save(name, frame, out_dir):
    rows = json.loads(frame.to_json(orient='records', force_ascii=False))
    path = os.path.join(out_dir, 'akshare', name + '.json')
    with open(path, 'w', encoding='utf-8') as handle:
        json.dump(rows, handle, ensure_ascii=False)
    return path, len(rows)


def cached(path):
    return os.path.exists(path) and os.path.getsize(path) > 10


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--out-dir', default='tmp-bank-outcome-audit')
    parser.add_argument('--force', action='store_true')
    args = parser.parse_args()
    root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    out_dir = os.path.abspath(os.path.join(root, args.out_dir))
    with open(os.path.join(root, 'scripts/research/v4-bank-residual-income-validation-ledger-2026-12-28.json'), encoding='utf-8') as handle:
        ledger = json.load(handle)
    os.makedirs(os.path.join(out_dir, 'akshare'), exist_ok=True)
    failures = 0
    for issuer in ledger['issuers']:
        symbol = issuer['canonicalSymbol']
        if symbol.startswith(('SHSE:', 'SZSE:')):
            code = symbol.split(':')[1]
            prefix = ('SH' if symbol.startswith('SHSE:') else 'SZ') + code
            statements = [
                ('balance', ak.stock_balance_sheet_by_yearly_em),
                ('profit', ak.stock_profit_sheet_by_yearly_em),
                ('cash', ak.stock_cash_flow_sheet_by_yearly_em),
            ]
            for kind, function in statements:
                path = os.path.join(out_dir, 'akshare', kind + '-' + code + '.json')
                if not args.force and cached(path):
                    print('cached', symbol, kind, flush=True)
                    continue
                try:
                    _, count = save(kind + '-' + code, function(symbol=prefix), out_dir)
                    print('OK', symbol, kind, count, flush=True)
                    time.sleep(0.2)
                except Exception as error:  # keep fetching the rest; report failures
                    print('ERR', symbol, kind, type(error).__name__, str(error)[:300], flush=True)
                    failures += 1
        elif symbol == 'HKSE:00005':
            labels = [('balance', '资产负债表'), ('profit', '利润表'), ('cash', '现金流量表')]
            for kind, label in labels:
                path = os.path.join(out_dir, 'akshare', 'hk-' + kind + '-00005.json')
                if not args.force and cached(path):
                    print('cached', symbol, kind, flush=True)
                    continue
                try:
                    frame = ak.stock_financial_hk_report_em(stock='00005', symbol=label, indicator='年度')
                    _, count = save('hk-' + kind + '-00005', frame, out_dir)
                    print('OK', symbol, kind, count, flush=True)
                    time.sleep(0.2)
                except Exception as error:
                    print('ERR', symbol, kind, type(error).__name__, str(error)[:300], flush=True)
                    failures += 1
    if failures:
        raise SystemExit(str(failures) + ' statement fetches failed')


if __name__ == '__main__':
    main()

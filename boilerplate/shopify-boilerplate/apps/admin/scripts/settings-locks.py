#!/usr/bin/env python3
"""Inspect/recover publication locks only after the application has stopped."""
import argparse, sqlite3
from pathlib import Path
p=argparse.ArgumentParser(description=__doc__)
p.add_argument('--database',required=True);p.add_argument('--shop');p.add_argument('--release',action='store_true');p.add_argument('--confirm-app-stopped',action='store_true')
a=p.parse_args()
if a.release and (not a.shop or not a.confirm_app_stopped):p.error('Release requires --shop and --confirm-app-stopped')
with sqlite3.connect(Path(a.database).resolve().as_uri()+'?mode=rw',uri=True) as c:
 if a.release:
  result=c.execute('DELETE FROM SettingsWriteLock WHERE shop=?',(a.shop,));print('Released locks:',result.rowcount)
 else:
  for shop,acquired in c.execute('SELECT shop,acquiredAt FROM SettingsWriteLock'):print(shop,acquired)

import importlib.util, sqlite3, tempfile, unittest
from pathlib import Path
spec=importlib.util.spec_from_file_location('db',Path(__file__).resolve().parents[2]/'apps/admin/scripts/database.py')
db=importlib.util.module_from_spec(spec);spec.loader.exec_module(db)
class DatabaseTests(unittest.TestCase):
 def test_backup_restore_and_refuse_overwrite(self):
  with tempfile.TemporaryDirectory() as d:
   source=Path(d)/'source.db';backup=Path(d)/'backup.db';restore=Path(d)/'restore.db'
   with sqlite3.connect(source) as c:c.execute('create table example(value text)');c.execute("insert into example values('persisted')")
   db.copy_database(source,backup);db.copy_database(backup,restore)
   with sqlite3.connect(restore) as c:self.assertEqual(c.execute('select value from example').fetchone()[0],'persisted')
   with self.assertRaises(ValueError):db.copy_database(source,restore)
 def test_corrupt_source_refused(self):
  with tempfile.TemporaryDirectory() as d:
   source=Path(d)/'bad';target=Path(d)/'copy';source.write_text('not a database')
   with self.assertRaises(sqlite3.DatabaseError):db.copy_database(source,target)
   self.assertFalse(target.exists())
if __name__=='__main__':unittest.main()

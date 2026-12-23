-- AlGraphy Studio — Performance Indexes Migration
-- Target: TiDB Cloud Serverless (v8.5, supports CREATE INDEX IF NOT EXISTS)
-- Note: Standard MySQL 8.0 does not support IF NOT EXISTS on CREATE INDEX;
--       execute this script in TiDB Cloud SQL Editor or a client connected to TiDB.

CREATE INDEX IF NOT EXISTS idx_sessions_timestamp ON sessions (timestamp);

CREATE INDEX IF NOT EXISTS idx_site_projects_start_date ON site_projects (Start_Date);
CREATE INDEX IF NOT EXISTS idx_site_projects_status ON site_projects (Status);
CREATE INDEX IF NOT EXISTS idx_site_projects_client_id ON site_projects (client_id);

CREATE INDEX IF NOT EXISTS idx_site_services_cat_order ON site_services (category_id, display_order);
CREATE INDEX IF NOT EXISTS idx_service_categories_order ON service_categories (display_order);

CREATE INDEX IF NOT EXISTS idx_project_gallery_project_id ON project_gallery (project_id);

CREATE INDEX IF NOT EXISTS idx_time_logs_project_id ON time_logs (project_id);
CREATE INDEX IF NOT EXISTS idx_time_logs_employee_id ON time_logs (employee_id);

CREATE INDEX IF NOT EXISTS idx_site_footer_links_cat_order ON site_footer_links (category, order_index);

CREATE INDEX IF NOT EXISTS idx_potential_clients_created_at ON potential_clients (Created_At);

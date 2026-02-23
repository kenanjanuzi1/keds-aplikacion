
-- Ky skript shton lidhjet (Foreign Keys) dhe Indekset për performancë
-- Ekzekutojeni këtë pasi të keni krijuar tabelat

-- 1. Lidhja mes Ankesave dhe Përdoruesve (nëse fshihet useri, ankesa mbetet por owner bëhet NULL)
ALTER TABLE complaints
ADD CONSTRAINT fk_complaints_user
FOREIGN KEY ("ownerUserId") REFERENCES users("workerId")
ON DELETE SET NULL;

-- 2. Lidhja mes Raporteve dhe Përdoruesve
ALTER TABLE reports
ADD CONSTRAINT fk_reports_user
FOREIGN KEY ("ownerUserId") REFERENCES users("workerId")
ON DELETE SET NULL;

-- 3. Lidhja mes Mesazheve dhe Temave (Threads)
ALTER TABLE private_messages
ADD CONSTRAINT fk_messages_thread
FOREIGN KEY (thread_id) REFERENCES private_threads(id)
ON DELETE CASCADE;

-- 4. Lidhja mes Bashkëpunëtorëve dhe Përdoruesve
ALTER TABLE field_collaborators
ADD CONSTRAINT fk_collaborator_inkasant
FOREIGN KEY ("inkasantId") REFERENCES users("workerId")
ON DELETE CASCADE;

-- 5. Lidhja mes Aktiviteteve dhe Përdoruesve (krijuesit)
-- Kujdes: Kjo supozon që created_by është workerId. Nëse është emër, kjo mund të dështojë.
-- Për siguri, po e lëmë pa FK strikte për momentin ose mund ta shtoni nëse jeni të sigurt.
-- ALTER TABLE activities ADD CONSTRAINT fk_activities_user FOREIGN KEY (created_by) REFERENCES users("workerId");

-- INDEKSET PËR SHPEJTËSI (Performance Tuning)
-- Këto indekse ndihmojnë që kërkimet dhe filtrimet të jenë shumë më të shpejta

-- Për kërkim të shpejtë të konsumatorëve sipas lexuesit/inkasantit
CREATE INDEX IF NOT EXISTS idx_consumers_lexuesi ON consumers(lexuesi);
CREATE INDEX IF NOT EXISTS idx_consumers_inkasanti ON consumers(inkasanti);
CREATE INDEX IF NOT EXISTS idx_consumers_tsCode ON consumers("tsCode");

-- Për filtrim të shpejtë të ankesave/raporteve sipas userit
CREATE INDEX IF NOT EXISTS idx_complaints_owner ON complaints("ownerUserId");
CREATE INDEX IF NOT EXISTS idx_reports_owner ON reports("ownerUserId");

-- Për chat dhe mesazhe
CREATE INDEX IF NOT EXISTS idx_messages_thread ON private_messages(thread_id);
CREATE INDEX IF NOT EXISTS idx_threads_participant ON private_threads(participant_user_id);

-- Për aktivitete sipas datës dhe userit
CREATE INDEX IF NOT EXISTS idx_activities_date ON activities(activity_date);
CREATE INDEX IF NOT EXISTS idx_activities_consumer ON activities(consumer_id);

-- Për login të shpejtë
CREATE INDEX IF NOT EXISTS idx_users_workerId ON users("workerId");
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

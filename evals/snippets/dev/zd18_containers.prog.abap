REPORT zd18_containers.
DATA ls_cluster TYPE rfblg.   "@ pool-cluster-container fails
SELECT COUNT( * ) FROM cdcls INTO gv_count.   "@ pool-cluster-container fails
SELECT * FROM dd06l INTO TABLE gt_pools WHERE as4local = 'A'.   "@ pool-cluster-container fails
SELECT * FROM cdpos INTO TABLE gt_changes WHERE objectclas = 'DEBI'.
SELECT * FROM bseg INTO TABLE gt_bseg WHERE bukrs = '1000' AND belnr = '1' AND gjahr = '2024'.
SELECT * FROM dd02l INTO TABLE gt_tables WHERE as4local = 'A'.

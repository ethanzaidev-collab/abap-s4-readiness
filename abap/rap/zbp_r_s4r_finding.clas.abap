"! Behavior of an S/4HANA finding. The rules for the status are in
"! zcl_s4r_finding_status, where they can be tested without the RAP framework.
CLASS zbp_r_s4r_finding DEFINITION
  PUBLIC
  ABSTRACT
  FINAL
  FOR BEHAVIOR OF zr_s4r_finding.
ENDCLASS.



CLASS zbp_r_s4r_finding IMPLEMENTATION.
ENDCLASS.

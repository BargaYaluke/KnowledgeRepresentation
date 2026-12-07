(define (domain abyss-archive)
  (:requirements :strips :typing)
  (:types robot room)
  (:predicates
    (at ?r - robot ?p - room) (link ?from - room ?to - room)
    (engineer ?r - robot) (retriever ?r - robot)
    (console ?p - room) (archive-port ?p - room) (depot ?p - room)
    (accessible ?p - room) (box-at ?p - room) (cargo ?r - robot)
    (diver-at ?p - room) (diver-has-box) (signal-clear) (tracking)
    (clamp-ready) (clamp-tripped) (relay-panel ?p - room)
    (grid-online) (grid-offline) (delivered) (captured))

  (:action move
    :parameters (?r - robot ?from - room ?to - room)
    :precondition (and (at ?r ?from) (link ?from ?to))
    :effect (and (not (at ?r ?from)) (at ?r ?to)))

  (:action open-hatch
    :parameters (?r - robot ?panel - room ?port - room)
    :precondition (and (engineer ?r) (at ?r ?panel) (console ?panel) (archive-port ?port))
    :effect (accessible ?port))

  (:action collect-box
    :parameters (?r - robot ?p - room)
    :precondition (and (retriever ?r) (at ?r ?p) (box-at ?p) (accessible ?p) (clamp-ready) (grid-online))
    :effect (and (not (box-at ?p)) (cargo ?r)))

  (:action deposit-box
    :parameters (?r - robot ?p - room)
    :precondition (and (retriever ?r) (at ?r ?p) (depot ?p) (cargo ?r) (clamp-ready) (grid-online))
    :effect (and (not (cargo ?r)) (delivered)))

  (:action reset-clamp
    :parameters (?r - robot ?p - room)
    :precondition (and (engineer ?r) (at ?r ?p) (depot ?p) (clamp-tripped))
    :effect (and (not (clamp-tripped)) (clamp-ready)))

  (:action restore-grid
    :parameters (?r - robot ?p - room)
    :precondition (and (engineer ?r) (at ?r ?p) (relay-panel ?p) (grid-offline))
    :effect (and (not (grid-offline)) (grid-online)))

  (:action activate-tracking
    :parameters (?r - robot ?p - room)
    :precondition (and (engineer ?r) (at ?r ?p) (console ?p) (signal-clear) (diver-has-box))
    :effect (tracking))

  (:action intercept
    :parameters (?r - robot ?p - room)
    :precondition (and (retriever ?r) (at ?r ?p) (diver-at ?p) (diver-has-box) (signal-clear) (tracking))
    :effect (captured))
)
